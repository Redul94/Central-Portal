
"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

type Warranty = {
    id: number;
    product_id: string;
    product_name: string;
    serial: string | null;
    inventory_asset_id: number | null;
    invoice_no: string | null;
    supplier_name: string | null;
    start_date: string | null;
    end_date: string | null;
    asset_code: string | null;
    brand: string | null;
    model: string | null;
};

type Asset = {
    id: number;
    asset_code: string;
    brand: string | null;
    model: string | null;
    serial_number: string | null;
    asset_status: string;
    category_name: string;
};

type Summary = {
    totalWarranties: number;
    linkedWarranties: number;
    unlinkedWarranties: number;
};

type ApiData = {
    success: boolean;
    message?: string;
    warranties?: Warranty[];
    assets?: Asset[];
    summary?: Summary;
};

type StatusFilter =
    | "ALL"
    | "LINKED"
    | "UNLINKED";

const API_URL =
    "/api/admin/inventory/warranty-links";

// ==========================================
// DATE FORMAT
// ==========================================

function formatDate(
    value: string | null
) {
    if (!value) return "-";

    const dateText = value.slice(0, 10);
    const parts = dateText.split("-");

    if (parts.length !== 3) {
        return dateText;
    }

    return [
        parts[2],
        parts[1],
        parts[0],
    ].join("-");
}

// ==========================================
// WARRANTY STATUS
// ==========================================

function getWarrantyStatus(
    endDate: string | null
) {
    if (!endDate) {
        return {
            label: "UNKNOWN",
            className:
                "bg-gray-100 text-gray-700",
        };
    }

    const expiry = endDate.slice(0, 10);

    const today = new Date();
    const todayText = [
        today.getFullYear(),
        String(
            today.getMonth() + 1
        ).padStart(2, "0"),
        String(
            today.getDate()
        ).padStart(2, "0"),
    ].join("-");

    const remainingDays = Math.ceil(
        (
            new Date(
                `${expiry}T00:00:00`
            ).getTime() -
            new Date(
                `${todayText}T00:00:00`
            ).getTime()
        ) / 86400000
    );

    if (remainingDays < 0) {
        return {
            label: "EXPIRED",
            className:
                "bg-red-100 text-red-700",
        };
    }

    if (remainingDays <= 30) {
        return {
            label: "EXPIRING SOON",
            className:
                "bg-amber-100 text-amber-800",
        };
    }

    return {
        label: "ACTIVE",
        className:
            "bg-green-100 text-green-700",
    };
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function WarrantyLinksPage() {
    const [warranties, setWarranties] =
        useState<Warranty[]>([]);

    const [assets, setAssets] =
        useState<Asset[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [savingId, setSavingId] =
        useState<number | null>(null);

    const [search, setSearch] =
        useState("");

    const [statusFilter, setStatusFilter] =
        useState<StatusFilter>("ALL");

    const [selectedAssets, setSelectedAssets] =
        useState<Record<number, string>>({});

    const [message, setMessage] =
        useState("");

    const [error, setError] =
        useState("");

    // ======================================
    // LOAD DATA
    // ======================================

    const loadData = useCallback(
        async () => {
            setLoading(true);
            setError("");

            try {
                const response = await fetch(
                    API_URL,
                    {
                        method: "GET",
                        cache: "no-store",
                    }
                );

                const data: ApiData =
                    await response.json();

                if (
                    !response.ok ||
                    !data.success
                ) {
                    throw new Error(
                        data.message ||
                        "Unable to load warranty records."
                    );
                }

                const warrantyRows =
                    data.warranties || [];

                setWarranties(
                    warrantyRows
                );

                setAssets(
                    data.assets || []
                );

                const selections:
                    Record<number, string> = {};

                for (
                    const warranty of warrantyRows
                ) {
                    selections[warranty.id] =
                        warranty.inventory_asset_id ===
                            null
                            ? ""
                            : String(
                                warranty.inventory_asset_id
                            );
                }

                setSelectedAssets(
                    selections
                );

            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load data."
                );
            } finally {
                setLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        void loadData();
    }, [loadData]);

    // ======================================
    // SUMMARY
    // ======================================

    const summary = useMemo(() => {
        const linked =
            warranties.filter(
                (warranty) =>
                    warranty.inventory_asset_id !==
                    null
            ).length;

        return {
            total: warranties.length,
            linked,
            unlinked:
                warranties.length - linked,
        };
    }, [warranties]);

    // ======================================
    // FILTER DATA
    // ======================================

    const filteredWarranties = useMemo(
        () => {
            const keyword =
                search.toLowerCase().trim();

            return warranties.filter(
                (warranty) => {
                    const isLinked =
                        warranty.inventory_asset_id !==
                        null;

                    if (
                        statusFilter ===
                        "LINKED" &&
                        !isLinked
                    ) {
                        return false;
                    }

                    if (
                        statusFilter ===
                        "UNLINKED" &&
                        isLinked
                    ) {
                        return false;
                    }

                    if (!keyword) {
                        return true;
                    }

                    const searchable = [
                        warranty.product_id,
                        warranty.product_name,
                        warranty.serial,
                        warranty.invoice_no,
                        warranty.supplier_name,
                        warranty.asset_code,
                    ]
                        .filter(Boolean)
                        .join(" ")
                        .toLowerCase();

                    return searchable.includes(
                        keyword
                    );
                }
            );
        },
        [
            warranties,
            search,
            statusFilter,
        ]
    );

    // ======================================
    // LINK OR UNLINK
    // ======================================

    async function updateLink(
        warranty: Warranty
    ) {
        const selected =
            selectedAssets[warranty.id] || "";

        const inventoryAssetId =
            selected
                ? Number(selected)
                : null;

        if (
            inventoryAssetId ===
            warranty.inventory_asset_id
        ) {
            setMessage(
                "No changes to save."
            );

            setError("");
            return;
        }

        const actionText =
            inventoryAssetId === null
                ? "unlink"
                : "link";

        const confirmed =
            window.confirm(
                `Are you sure you want to ${actionText} warranty ${warranty.product_id}?`
            );

        if (!confirmed) {
            return;
        }

        setSavingId(warranty.id);
        setMessage("");
        setError("");

        try {
            const response = await fetch(
                API_URL,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type":
                            "application/json",
                    },
                    body: JSON.stringify({
                        warrantyId:
                            warranty.id,
                        inventoryAssetId,
                    }),
                }
            );

            const data: ApiData =
                await response.json();

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.message ||
                    "Unable to update warranty link."
                );
            }

            setMessage(
                data.message ||
                "Warranty link updated."
            );

            await loadData();

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update link."
            );
        } finally {
            setSavingId(null);
        }
    }

    // ======================================
    // RENDER
    // ======================================

    return (
        <div className="min-h-screen bg-[#f4f4f4] px-4 py-6 text-[#111111] md:px-6">
            <div className="mx-auto max-w-7xl space-y-5">

                {/* HEADER */}

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold">
                            Warranty Integration
                        </h1>

                        <p className="mt-1 text-sm text-gray-600">
                            Link existing warranty records
                            with Inventory Assets.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setMessage("");
                            void loadData();
                        }}
                        disabled={loading}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
                    >
                        Refresh
                    </button>
                </div>

                {/* SUMMARY */}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <SummaryCard
                        title="Total Warranties"
                        value={summary.total}
                    />

                    <SummaryCard
                        title="Linked Warranties"
                        value={summary.linked}
                    />

                    <SummaryCard
                        title="Unlinked Warranties"
                        value={summary.unlinked}
                    />
                </div>

                {/* NOTIFICATIONS */}

                {message && (
                    <div
                        role="status"
                        className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
                    >
                        {message}
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                        {error}
                    </div>
                )}

                {/* FILTERS */}

                <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                    <div className="flex flex-col gap-3 md:flex-row">

                        <input
                            type="text"
                            value={search}
                            onChange={(event) =>
                                setSearch(
                                    event.target.value
                                )
                            }
                            placeholder="Search Warranty ID, Product, Serial, Invoice, Supplier or Asset Code..."
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#d4af37]"
                        />

                        <select
                            value={statusFilter}
                            onChange={(event) =>
                                setStatusFilter(
                                    event.target.value as
                                    StatusFilter
                                )
                            }
                            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#d4af37] md:w-48"
                        >
                            <option value="ALL">
                                All Records
                            </option>

                            <option value="LINKED">
                                Linked Only
                            </option>

                            <option value="UNLINKED">
                                Unlinked Only
                            </option>
                        </select>
                    </div>
                </div>

                {/* TABLE */}

                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-3">
                        <h2 className="font-semibold">
                            Warranty Asset Mapping
                        </h2>

                        <span className="text-sm text-gray-500">
                            Showing{" "}
                            {filteredWarranties.length}{" "}
                            records
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1150px] border-collapse text-left text-sm">

                            <thead className="bg-[#111111] text-white">
                                <tr>
                                    <th className="px-3 py-3">
                                        SL
                                    </th>
                                    <th className="px-3 py-3">
                                        Warranty ID
                                    </th>
                                    <th className="px-3 py-3">
                                        Product / Serial
                                    </th>
                                    <th className="px-3 py-3">
                                        Warranty Period
                                    </th>
                                    <th className="px-3 py-3">
                                        Warranty Status
                                    </th>
                                    <th className="px-3 py-3">
                                        Link Status
                                    </th>
                                    <th className="px-3 py-3">
                                        Inventory Asset
                                    </th>
                                    <th className="px-3 py-3">
                                        Action
                                    </th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-gray-200">

                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-10 text-center text-gray-500"
                                        >
                                            Loading warranty records...
                                        </td>
                                    </tr>
                                ) : filteredWarranties.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-10 text-center text-gray-500"
                                        >
                                            No warranty records found.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredWarranties.map(
                                        (
                                            warranty,
                                            index
                                        ) => {
                                            const warrantyStatus =
                                                getWarrantyStatus(
                                                    warranty.end_date
                                                );

                                            const linked =
                                                warranty.inventory_asset_id !==
                                                null;

                                            const currentSelection =
                                                selectedAssets[
                                                warranty.id
                                                ] || "";

                                            const originalSelection =
                                                linked
                                                    ? String(
                                                        warranty.inventory_asset_id
                                                    )
                                                    : "";

                                            const hasChanges =
                                                currentSelection !==
                                                originalSelection;

                                            const isSaving =
                                                savingId ===
                                                warranty.id;

                                            return (
                                                <tr
                                                    key={
                                                        warranty.id
                                                    }
                                                    className="hover:bg-gray-50"
                                                >
                                                    <td className="px-3 py-3">
                                                        {index + 1}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <div className="font-semibold">
                                                            {
                                                                warranty.product_id
                                                            }
                                                        </div>

                                                        <div className="text-xs text-gray-500">
                                                            DB ID:{" "}
                                                            {
                                                                warranty.id
                                                            }
                                                        </div>
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <div className="font-medium">
                                                            {
                                                                warranty.product_name
                                                            }
                                                        </div>

                                                        <div className="text-xs text-gray-500">
                                                            SN:{" "}
                                                            {
                                                                warranty.serial ||
                                                                "-"
                                                            }
                                                        </div>
                                                    </td>

                                                    <td className="px-3 py-3 text-xs">
                                                        <div>
                                                            Start:{" "}
                                                            {formatDate(
                                                                warranty.start_date
                                                            )}
                                                        </div>

                                                        <div className="mt-1">
                                                            End:{" "}
                                                            {formatDate(
                                                                warranty.end_date
                                                            )}
                                                        </div>
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${warrantyStatus.className}`}
                                                        >
                                                            {
                                                                warrantyStatus.label
                                                            }
                                                        </span>
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${linked
                                                                    ? "bg-green-100 text-green-700"
                                                                    : "bg-gray-100 text-gray-700"
                                                                }`}
                                                        >
                                                            {linked
                                                                ? "LINKED"
                                                                : "UNLINKED"}
                                                        </span>

                                                        {linked && (
                                                            <div className="mt-1 text-xs font-medium text-gray-600">
                                                                {
                                                                    warranty.asset_code
                                                                }
                                                            </div>
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <select
                                                            aria-label={`Inventory Asset for warranty ${warranty.product_id}`}
                                                            value={
                                                                currentSelection
                                                            }
                                                            disabled={
                                                                savingId !==
                                                                null
                                                            }
                                                            onChange={(
                                                                event
                                                            ) =>
                                                                setSelectedAssets(
                                                                    (
                                                                        previous
                                                                    ) => ({
                                                                        ...previous,
                                                                        [warranty.id]:
                                                                            event
                                                                                .target
                                                                                .value,
                                                                    })
                                                                )
                                                            }
                                                            className="w-full min-w-[250px] rounded-lg border border-gray-300 bg-white px-2 py-2 text-xs outline-none focus:border-[#d4af37]"
                                                        >
                                                            <option value="">
                                                                -- No Asset Link --
                                                            </option>

                                                            {assets.map(
                                                                (asset) => (
                                                                    <option
                                                                        key={
                                                                            asset.id
                                                                        }
                                                                        value={
                                                                            asset.id
                                                                        }
                                                                    >
                                                                        {
                                                                            asset.asset_code
                                                                        }{" "}
                                                                        |{" "}
                                                                        {
                                                                            asset.category_name
                                                                        }{" "}
                                                                        |{" "}
                                                                        {
                                                                            asset.serial_number ||
                                                                            asset.brand ||
                                                                            "-"
                                                                        }
                                                                    </option>
                                                                )
                                                            )}
                                                        </select>
                                                    </td>

                                                    <td className="px-3 py-3">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                void updateLink(
                                                                    warranty
                                                                )
                                                            }
                                                            disabled={
                                                                !hasChanges ||
                                                                savingId !==
                                                                null
                                                            }
                                                            className="rounded-lg bg-[#d4af37] px-4 py-2 text-xs font-bold text-[#111111] hover:bg-[#b99625] disabled:cursor-not-allowed disabled:opacity-40"
                                                        >
                                                            {isSaving
                                                                ? "Saving..."
                                                                : currentSelection ===
                                                                    ""
                                                                    ? "Unlink"
                                                                    : "Save Link"}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        }
                                    )
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* FOOTER */}

                <p className="text-xs text-gray-500">
                    Warranty IDs, invoice details,
                    suppliers and existing warranty
                    dates are preserved. Linking
                    changes only the Inventory Asset
                    reference.
                </p>
            </div>
        </div>
    );
}

// ==========================================
// SUMMARY CARD
// ==========================================

function SummaryCard({
    title,
    value,
}: {
    title: string;
    value: number;
}) {
    return (
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {title}
            </p>

            <p className="mt-2 text-3xl font-bold text-[#111111]">
                {value}
            </p>

            <div className="mt-3 h-1 w-12 rounded-full bg-[#d4af37]" />
        </div>
    );
}
