
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { verifySessionToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// ADMIN AUTHENTICATION
// ==========================================

async function getAdmin() {
    const cookieStore = await cookies();

    const token =
        cookieStore.get("auko_session")?.value;

    if (!token) return null;

    const session =
        await verifySessionToken(token);

    if (!session) return null;

    const result = await db.query(
        `
        SELECT id, role, account_status
        FROM portal_users
        WHERE id = $1
        LIMIT 1
        `,
        [session.userId]
    );

    const admin = result.rows[0];

    if (
        !admin ||
        admin.account_status !== "ACTIVE" ||
        !["ADMIN", "SUPER_ADMIN"].includes(
            admin.role
        )
    ) {
        return null;
    }

    return admin;
}

// ==========================================
// SAME-ORIGIN CHECK
// ==========================================

function isValidOrigin(request: Request) {
    const origin =
        request.headers.get("origin");

    if (!origin) {
        return true;
    }

    try {
        return (
            new URL(origin).origin ===
            new URL(request.url).origin
        );
    } catch {
        return false;
    }
}

// ==========================================
// GET WARRANTY AND ASSET LISTS
// ==========================================

export async function GET() {
    try {
        const admin = await getAdmin();

        if (!admin) {
            return Response.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                { status: 403 }
            );
        }

        const [
            warrantyResult,
            assetResult,
        ] = await Promise.all([
            db.query(
                `
                SELECT
                    w.id::int AS id,
                    w.product_id,
                    w.product_name,
                    w.serial,
                    w.inventory_asset_id::int
                        AS inventory_asset_id,
                    w.invoice_no,
                    w.supplier_name,
                    w.start_date,
                    w.end_date,
                    a.asset_code,
                    a.brand,
                    a.model
                FROM it_asset_warranties w
                LEFT JOIN inventory_assets a
                    ON a.id =
                       w.inventory_asset_id
                ORDER BY w.id ASC
                `
            ),

            db.query(
                `
                SELECT
                    a.id::int AS id,
                    a.asset_code,
                    a.brand,
                    a.model,
                    a.serial_number,
                    a.asset_status,
                    c.category_name
                FROM inventory_assets a
                INNER JOIN inventory_categories c
                    ON c.id = a.category_id
                ORDER BY a.asset_code ASC
                `
            ),
        ]);

        const linkedCount =
            warrantyResult.rows.filter(
                (row) =>
                    row.inventory_asset_id !== null
            ).length;

        return Response.json({
            success: true,
            warranties: warrantyResult.rows,
            assets: assetResult.rows,
            summary: {
                totalWarranties:
                    warrantyResult.rows.length,
                linkedWarranties:
                    linkedCount,
                unlinkedWarranties:
                    warrantyResult.rows.length -
                    linkedCount,
            },
        });
    } catch (error) {
        console.error(
            "Warranty integration GET error:",
            error
        );

        return Response.json(
            {
                success: false,
                message:
                    "Unable to load warranty links.",
            },
            { status: 500 }
        );
    }
}

// ==========================================
// PATCH WARRANTY-ASSET RELATIONSHIP
// ==========================================

export async function PATCH(request: Request) {
    try {
        const admin = await getAdmin();

        if (!admin) {
            return Response.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                { status: 403 }
            );
        }

        if (!isValidOrigin(request)) {
            return Response.json(
                {
                    success: false,
                    message: "Invalid request origin.",
                },
                { status: 403 }
            );
        }

        const body = await request.json();

        const warrantyId =
            Number(body.warrantyId);

        const rawAssetId =
            body.inventoryAssetId;

        const inventoryAssetId =
            rawAssetId === null ||
                rawAssetId === "" ||
                rawAssetId === undefined
                ? null
                : Number(rawAssetId);

        if (
            !Number.isSafeInteger(warrantyId) ||
            warrantyId <= 0
        ) {
            return Response.json(
                {
                    success: false,
                    message:
                        "Invalid Warranty ID.",
                },
                { status: 400 }
            );
        }

        if (
            inventoryAssetId !== null &&
            (
                !Number.isSafeInteger(
                    inventoryAssetId
                ) ||
                inventoryAssetId <= 0
            )
        ) {
            return Response.json(
                {
                    success: false,
                    message:
                        "Invalid Inventory Asset.",
                },
                { status: 400 }
            );
        }

        // Confirm selected asset exists
        if (inventoryAssetId !== null) {
            const assetResult =
                await db.query(
                    `
                    SELECT id
                    FROM inventory_assets
                    WHERE id = $1
                    LIMIT 1
                    `,
                    [inventoryAssetId]
                );

            if (assetResult.rowCount === 0) {
                return Response.json(
                    {
                        success: false,
                        message:
                            "Inventory Asset not found.",
                    },
                    { status: 404 }
                );
            }
        }

        // Link or unlink without changing
        // Warranty ID or Warranty details
        const result = await db.query(
            `
            UPDATE it_asset_warranties
            SET
                inventory_asset_id = $1,
                updated_at = NOW()
            WHERE id = $2
            RETURNING
                id::int AS id,
                product_id,
                product_name,
                inventory_asset_id::int
                    AS inventory_asset_id
            `,
            [
                inventoryAssetId,
                warrantyId,
            ]
        );

        if (result.rowCount === 0) {
            return Response.json(
                {
                    success: false,
                    message:
                        "Warranty record not found.",
                },
                { status: 404 }
            );
        }

        return Response.json({
            success: true,
            message:
                inventoryAssetId === null
                    ? "Warranty unlinked successfully."
                    : "Warranty linked successfully.",
            warranty: result.rows[0],
        });

    } catch (error) {
        console.error(
            "Warranty integration PATCH error:",
            error
        );

        return Response.json(
            {
                success: false,
                message:
                    "Unable to update warranty link.",
            },
            { status: 500 }
        );
    }
}
