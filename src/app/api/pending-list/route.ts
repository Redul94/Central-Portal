
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { verifySessionToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIELDS = [
    "dept_issue",
    "sub_section",
    "priority",
    "job_description",
    "responsible_persons",
    "action_time",
    "weekly_progress",
    "cumulative_progress",
    "recovery_plan",
] as const;

type Field = (typeof FIELDS)[number];

type JobInput = Partial<Record<Field, string>>;

function errorResponse(message: string, status = 400) {
    return Response.json(
        { success: false, message },
        { status }
    );
}

function validReportDate(value: string): boolean {
    const match = value.match(
        /^(\d{2})\.(\d{2})\.(\d{4})$/
    );

    if (!match) return false;

    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);

    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

async function currentUser() {
    const token = (await cookies()).get("auko_session")?.value;

    if (!token) return null;

    const session = await verifySessionToken(token);

    if (!session) return null;

    const result = await db.query(
        `SELECT id, role, account_status
     FROM public.portal_users
     WHERE id = $1`,
        [session.userId]
    );

    const user = result.rows[0];

    if (!user || user.account_status !== "ACTIVE") {
        return null;
    }

    return {
        id: Number(user.id),
        canEdit: ["ADMIN", "SUPER_ADMIN"].includes(user.role),
    };
}

function normalize(input: JobInput) {
    const values = {} as Record<Field, string>;

    for (const field of FIELDS) {
        const value = input[field];

        if (value != null && typeof value !== "string") {
            throw new Error(`Invalid field: ${field}`);
        }

        values[field] = value ?? "";

        if (values[field].length > 10000) {
            throw new Error(`${field} exceeds the character limit`);
        }
    }

    return values;
}

// ======================================================
// GET ALL JOBS
// ======================================================

export async function GET() {
    try {
        const user = await currentUser();

        if (!user) {
            return errorResponse("Unauthorized", 401);
        }

        const result = await db.query(
            `SELECT
         id,
         source_row,
         report_date,
         dept_issue,
         sub_section,
         priority,
         job_description,
         responsible_persons,
         action_time,
         weekly_progress,
         cumulative_progress,
         recovery_plan,
         updated_at
       FROM public.it_pending_jobs
       ORDER BY source_row ASC, id ASC`
        );

        // All imported and newly added records share
        // the current report date.
        const dateResult = await db.query(
            `SELECT report_date
       FROM public.it_pending_jobs
       WHERE report_date <> ''
       ORDER BY updated_at DESC, id DESC
       LIMIT 1`
        );

        return Response.json({
            success: true,
            jobs: result.rows,
            canEdit: user.canEdit,
            reportDate:
                dateResult.rows[0]?.report_date ?? "29.09.2026",
        });
    } catch (error) {
        console.error("IT Pending List GET:", error);

        return errorResponse(
            "Unable to load IT Pending List",
            500
        );
    }
}

// ======================================================
// POST: ADD JOB / IMPORT EXCEL
// ======================================================

export async function POST(request: Request) {
    const user = await currentUser();

    if (!user?.canEdit) {
        return errorResponse("Admin access required", 403);
    }

    try {
        const body = await request.json();

        // ADD NEW JOB
        if (body.action === "add") {
            const job = normalize(body.job ?? {});

            if (!job.job_description.trim()) {
                return errorResponse("Job Description is required");
            }

            const client = await db.connect();

            try {
                await client.query("BEGIN");

                await client.query(
                    "LOCK TABLE public.it_pending_jobs IN SHARE ROW EXCLUSIVE MODE"
                );

                const result = await client.query(
                    `INSERT INTO public.it_pending_jobs (
             source_row,
             report_date,
             dept_issue,
             sub_section,
             priority,
             job_description,
             responsible_persons,
             action_time,
             weekly_progress,
             cumulative_progress,
             recovery_plan,
             updated_by
           )
           SELECT
             GREATEST(COALESCE(MAX(source_row), 4) + 1, 23),
             $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
           FROM public.it_pending_jobs
           RETURNING id`,
                    [
                        String(body.report_date ?? "29.09.2026"),
                        job.dept_issue,
                        job.sub_section,
                        job.priority,
                        job.job_description,
                        job.responsible_persons,
                        job.action_time,
                        job.weekly_progress,
                        job.cumulative_progress,
                        job.recovery_plan,
                        user.id,
                    ]
                );

                await client.query("COMMIT");

                return Response.json({
                    success: true,
                    message: "Job added successfully",
                    id: result.rows[0].id,
                });
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            } finally {
                client.release();
            }
        }

        // IMPORT ORIGINAL EXCEL ROWS
        if (body.action === "import") {
            if (
                !Array.isArray(body.jobs) ||
                body.jobs.length === 0 ||
                body.jobs.length > 500
            ) {
                return errorResponse("Invalid Excel import rows");
            }

            const prepared = body.jobs.map(
                (item: JobInput & {
                    source_row: number;
                    report_date: string;
                }) => ({
                    sourceRow: Number(item.source_row),
                    reportDate: String(item.report_date ?? ""),
                    fields: normalize(item),
                })
            );

            const uniqueRows = new Set<number>();

            for (const row of prepared) {
                if (
                    !Number.isSafeInteger(row.sourceRow) ||
                    row.sourceRow < 5 ||
                    uniqueRows.has(row.sourceRow)
                ) {
                    return errorResponse(
                        "Duplicate or invalid Excel source row"
                    );
                }

                uniqueRows.add(row.sourceRow);
            }

            const client = await db.connect();

            try {
                await client.query("BEGIN");

                let inserted = 0;

                for (const item of prepared) {
                    const d = item.fields;

                    const result = await client.query(
                        `INSERT INTO public.it_pending_jobs (
               source_row,
               report_date,
               dept_issue,
               sub_section,
               priority,
               job_description,
               responsible_persons,
               action_time,
               weekly_progress,
               cumulative_progress,
               recovery_plan,
               updated_by
             )
             VALUES (
               $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12
             )
             ON CONFLICT (source_row) DO NOTHING
             RETURNING id`,
                        [
                            item.sourceRow,
                            item.reportDate,
                            d.dept_issue,
                            d.sub_section,
                            d.priority,
                            d.job_description,
                            d.responsible_persons,
                            d.action_time,
                            d.weekly_progress,
                            d.cumulative_progress,
                            d.recovery_plan,
                            user.id,
                        ]
                    );

                    inserted += result.rowCount ?? 0;
                }

                await client.query("COMMIT");

                return Response.json({
                    success: true,
                    inserted,
                    skipped: prepared.length - inserted,
                    message:
                        `${inserted} jobs imported; ` +
                        `${prepared.length - inserted} existing rows preserved.`,
                });
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            } finally {
                client.release();
            }
        }

        return errorResponse("Invalid action");
    } catch (error) {
        console.error("IT Pending List POST:", error);

        return errorResponse(
            "Unable to save pending jobs",
            500
        );
    }
}

// ======================================================
// PATCH: UPDATE REPORT DATE / UPDATE JOB
// ======================================================

export async function PATCH(request: Request) {
    const user = await currentUser();

    if (!user?.canEdit) {
        return errorResponse("Admin access required", 403);
    }

    try {
        const body = await request.json();

        // ========================================
        // SAVE REPORT DATE
        // ========================================

        if (body.action === "update_report_date") {
            const reportDate = String(
                body.report_date ?? ""
            ).trim();

            if (!validReportDate(reportDate)) {
                return errorResponse(
                    "Enter a valid date in DD.MM.YYYY format"
                );
            }

            // Update all job rows so the report has
            // one consistent date after refresh.
            const result = await db.query(
                `UPDATE public.it_pending_jobs
         SET report_date = $1,
             updated_by = $2,
             updated_at = NOW()`,
                [reportDate, user.id]
            );

            return Response.json({
                success: true,
                message: "Report date updated successfully",
                report_date: reportDate,
                affectedJobs: result.rowCount ?? 0,
            });
        }

        // ========================================
        // UPDATE EXISTING JOB
        // ========================================

        const id = Number(body.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return errorResponse("Invalid Job ID");
        }

        const job = normalize(body.job ?? {});

        if (!job.job_description.trim()) {
            return errorResponse("Job Description is required");
        }

        const result = await db.query(
            `UPDATE public.it_pending_jobs
       SET dept_issue = $2,
           sub_section = $3,
           priority = $4,
           job_description = $5,
           responsible_persons = $6,
           action_time = $7,
           weekly_progress = $8,
           cumulative_progress = $9,
           recovery_plan = $10,
           updated_by = $11,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
            [
                id,
                job.dept_issue,
                job.sub_section,
                job.priority,
                job.job_description,
                job.responsible_persons,
                job.action_time,
                job.weekly_progress,
                job.cumulative_progress,
                job.recovery_plan,
                user.id,
            ]
        );

        if (!result.rowCount) {
            return errorResponse("Job not found", 404);
        }

        return Response.json({
            success: true,
            message: "Job updated successfully",
        });
    } catch (error) {
        console.error("IT Pending List PATCH:", error);

        return errorResponse(
            "Unable to update Pending List",
            500
        );
    }
}

// ======================================================
// DELETE JOB
// ======================================================

export async function DELETE(request: Request) {
    const user = await currentUser();

    if (!user?.canEdit) {
        return errorResponse("Admin access required", 403);
    }

    try {
        const body = await request.json();
        const id = Number(body.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return errorResponse("Invalid Job ID");
        }

        const result = await db.query(
            `DELETE FROM public.it_pending_jobs
       WHERE id = $1`,
            [id]
        );

        if (!result.rowCount) {
            return errorResponse("Job not found", 404);
        }

        return Response.json({
            success: true,
            message: "Job deleted successfully",
        });
    } catch (error) {
        console.error("IT Pending List DELETE:", error);

        return errorResponse(
            "Unable to delete job",
            500
        );
    }
}
