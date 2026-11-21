
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { verifySessionToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VerifyBody = {
    assetId?: number;
    decision?: "IN_STOCK" | "UNDER_SERVICE";
    remarks?: string;
    serialConfirmed?: boolean;
    categoryConfirmed?: boolean;
    locationConfirmed?: boolean;
    physicalChecked?: boolean;
};

export async function POST(request: Request) {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get("auko_session")?.value;

        if (!token) {
            return Response.json(
                { success: false, message: "Unauthorized" },
                { status: 401 }
            );
        }

        const session = await verifySessionToken(token);

        if (!session) {
            return Response.json(
                { success: false, message: "Invalid session" },
                { status: 401 }
            );
        }

        const adminResult = await db.query(
            `SELECT id, role, account_status
             FROM portal_users WHERE id = $1`,
            [session.userId]
        );

        const admin = adminResult.rows[0];

        if (
            !admin ||
            admin.account_status !== "ACTIVE" ||
            !["ADMIN", "SUPER_ADMIN"].includes(admin.role)
        ) {
            return Response.json(
                { success: false, message: "Admin access required" },
                { status: 403 }
            );
        }

        const body: VerifyBody = await request.json();
        const assetId = Number(body.assetId);
        const decision = body.decision;
        const remarks = String(body.remarks ?? "").trim();

        if (!Number.isSafeInteger(assetId) || assetId <= 0) {
            return Response.json(
                { success: false, message: "Invalid Asset ID" },
                { status: 400 }
            );
        }

        if (
            decision !== "IN_STOCK" &&
            decision !== "UNDER_SERVICE"
        ) {
            return Response.json(
                { success: false, message: "Invalid verification decision" },
                { status: 400 }
            );
        }

        if (
            !body.serialConfirmed ||
            !body.categoryConfirmed ||
            !body.locationConfirmed ||
            !body.physicalChecked
        ) {
            return Response.json(
                {
                    success: false,
                    message: "Complete all verification checks first"
                },
                { status: 400 }
            );
        }

        if (remarks.length < 5) {
            return Response.json(
                { success: false, message: "Verification remarks required" },
                { status: 400 }
            );
        }

        const client = await db.connect();

        try {
            await client.query("BEGIN");

            const assetResult = await client.query(
                `SELECT id, asset_code, asset_status
                 FROM inventory_assets
                 WHERE id = $1
                 FOR UPDATE`,
                [assetId]
            );

            if (assetResult.rowCount === 0) {
                await client.query("ROLLBACK");
                return Response.json(
                    { success: false, message: "Asset not found" },
                    { status: 404 }
                );
            }

            if (
                assetResult.rows[0].asset_status !==
                "PENDING_VERIFICATION"
            ) {
                await client.query("ROLLBACK");
                return Response.json(
                    {
                        success: false,
                        message: "Asset is not pending verification"
                    },
                    { status: 409 }
                );
            }

            const active = await client.query(
                `SELECT id
                 FROM inventory_assignments
                 WHERE asset_id = $1
                   AND assignment_status = 'ACTIVE'
                 LIMIT 1`,
                [assetId]
            );

            if ((active.rowCount ?? 0) > 0) {
                await client.query("ROLLBACK");
                return Response.json(
                    {
                        success: false,
                        message: "Asset has an active assignment"
                    },
                    { status: 409 }
                );
            }

            await client.query(
                `INSERT INTO inventory_asset_verifications
                    (asset_id, verified_by, decision, remarks)
                 VALUES ($1, $2, $3, $4)`,
                [assetId, admin.id, decision, remarks]
            );

            await client.query(
                `UPDATE inventory_assets
                 SET asset_status = $2,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [assetId, decision]
            );

            await client.query("COMMIT");

            return Response.json({
                success: true,
                message: "Asset verification completed",
                assetId,
                status: decision
            });

        } catch (error) {
            await client.query("ROLLBACK");
            console.error("Asset verification error:", error);

            return Response.json(
                {
                    success: false,
                    message: "Unable to complete verification"
                },
                { status: 500 }
            );
        } finally {
            client.release();
        }

    } catch (error) {
        console.error("Verification request error:", error);

        return Response.json(
            { success: false, message: "Invalid verification request" },
            { status: 400 }
        );
    }
}
