
"use client";

import Link from "next/link";
import {
    FormEvent,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

// ==========================================
// TYPES
// ==========================================

type Category = {
    id: number;
    category_code: string;
    category_name: string;
    display_order: number;
};

type AssetStatus =
    | "PENDING_VERIFICATION"
    | "IN_STOCK"
    | "ASSIGNED"
    | "UNDER_SERVICE"
    | "RETIRED"
    | "DISPOSED"
    | "LOST";

type Asset = {
    id: number;
    asset_code: string;
    category_id: number;
    category_code: string;
    category_name: string;
    brand: string | null;
    model: string | null;
    serial_number: string | null;
    processor: string | null;
    ram_version: string | null;
    storage_info: string | null;
    windows_version: string | null;
    office_version: string | null;
    ad_or_workgroup: string | null;
    email_365: string | null;
    endpoint_security: string | null;
    computer_maintenance_status: string | null;
    data_backup_status: string | null;
    pending_work_support: string | null;
    cable_dressing: string | null;
    wooden_tray: string | null;
    device_requirements: string | null;
    purchase_date: string | null;
    warranty_start: string | null;
    warranty_end: string | null;
    asset_status: AssetStatus;
    remarks: string | null;
    assigned_user_id: number | null;
    assigned_employee_id: string | null;
    assigned_user_name: string | null;
    assigned_department: string | null;
    assigned_location: string | null;
};

type Props = {
    categories: Category[];
};

type FormData = {
    assetCode: string;
    categoryId: string;
    brand: string;
    model: string;
    serialNumber: string;
    processor: string;
    ramVersion: string;
    storageInfo: string;
    windowsVersion: string;
    officeVersion: string;
    adOrWorkgroup: string;
    email365: string;
    endpointSecurity: string;
    computerMaintenanceStatus: string;
    dataBackupStatus: string;
    pendingWorkSupport: string;
    cableDressing: string;
    woodenTray: string;
    deviceRequirements: string;
    purchaseDate: string;
    warrantyStart: string;
    warrantyEnd: string;
    assetStatus: string;
    remarks: string;
};

type CheckKey =
    | "serialConfirmed"
    | "categoryConfirmed"
    | "locationConfirmed"
    | "physicalChecked";

type VerifyChecks = Record<CheckKey, boolean>;

const emptyForm: FormData = {
    assetCode: "",
    categoryId: "",
    brand: "",
    model: "",
    serialNumber: "",
    processor: "",
    ramVersion: "",
    storageInfo: "",
    windowsVersion: "",
    officeVersion: "",
    adOrWorkgroup: "",
    email365: "",
    endpointSecurity: "",
    computerMaintenanceStatus: "",
    dataBackupStatus: "",
    pendingWorkSupport: "",
    cableDressing: "",
    woodenTray: "",
    deviceRequirements: "",
    purchaseDate: "",
    warrantyStart: "",
    warrantyEnd: "",
    assetStatus: "IN_STOCK",
    remarks: "",
};

const initialChecks: VerifyChecks = {
    serialConfirmed: false,
    categoryConfirmed: false,
    locationConfirmed: false,
    physicalChecked: false,
};

const inputClass =
    "h-11 w-full border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none focus:border-[#d4af37]";

const labelClass =
    "mb-2 block text-sm font-semibold text-gray-700";

// ==========================================
// FORM FIELD CONFIGURATION
// ==========================================

type FieldConfig = {
    key: keyof FormData;
    label: string;
    placeholder?: string;
    type?: "text" | "date";
};

const computerFields: FieldConfig[] = [
    { key: "processor", label: "Processor", placeholder: "Intel Core i5" },
    { key: "ramVersion", label: "RAM", placeholder: "16 GB DDR4" },
    { key: "storageInfo", label: "Storage", placeholder: "512 GB SSD" },
    { key: "windowsVersion", label: "Windows Version" },
    { key: "officeVersion", label: "Office Version" },
    { key: "adOrWorkgroup", label: "AD / Workgroup" },
    { key: "email365", label: "Email / 365" },
    { key: "endpointSecurity", label: "Endpoint Security" },
];

const maintenanceFields: FieldConfig[] = [
    { key: "computerMaintenanceStatus", label: "Maintenance Status" },
    { key: "dataBackupStatus", label: "Data Backup Status" },
    { key: "cableDressing", label: "Cable Dressing" },
    { key: "woodenTray", label: "Wooden Tray" },
    { key: "pendingWorkSupport", label: "Pending Work / Support" },
    { key: "deviceRequirements", label: "Device Requirements" },
];

// ==========================================
// HELPERS
// ==========================================

function prettyDate(value: string | null) {
    if (!value) return "—";

    const dateOnly = value.slice(0, 10);
    const date = new Date(`${dateOnly}T00:00:00`);

    if (Number.isNaN(date.getTime())) return dateOnly;

    return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function statusStyle(status: AssetStatus) {
    switch (status) {
        case "PENDING_VERIFICATION":
            return "border-amber-300 bg-amber-50 text-amber-800";
        case "IN_STOCK":
            return "border-blue-300 bg-blue-50 text-blue-700";
        case "ASSIGNED":
            return "border-green-300 bg-green-50 text-green-700";
        case "UNDER_SERVICE":
            return "border-orange-300 bg-orange-50 text-orange-700";
        case "RETIRED":
            return "border-gray-300 bg-gray-100 text-gray-700";
        case "DISPOSED":
            return "border-gray-300 bg-gray-100 text-gray-600";
        case "LOST":
            return "border-red-300 bg-red-50 text-red-700";
        default:
            return "border-gray-300 bg-white text-gray-700";
    }
}

function warrantyStatus(value: string | null) {
    if (!value) {
        return {
            label: "Not Recorded",
            className: "text-gray-500",
        };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const end = new Date(`${value.slice(0, 10)}T00:00:00`);

    if (end.getTime() < today.getTime()) {
        return {
            label: "Expired",
            className: "font-semibold text-red-600",
        };
    }

    return {
        label: "Active",
        className: "font-semibold text-green-600",
    };
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function AssetsManagement({ categories }: Props) {
    const [assets, setAssets] = useState<Asset[]>([]);
    const [form, setForm] = useState<FormData>(emptyForm);

    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [showAddForm, setShowAddForm] = useState(false);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");

    const [message, setMessage] = useState("");
    const [success, setSuccess] = useState(false);

    // ========================================
    // VERIFICATION STATE
    // ========================================

    const [verifyAsset, setVerifyAsset] = useState<Asset | null>(null);

    const [verifyDecision, setVerifyDecision] = useState<
        "IN_STOCK" | "UNDER_SERVICE"
    >("IN_STOCK");

    const [verifyRemarks, setVerifyRemarks] = useState("");
    const [verifyChecks, setVerifyChecks] =
        useState<VerifyChecks>(initialChecks);

    const [verifying, setVerifying] = useState(false);
    const [verifyMessage, setVerifyMessage] = useState("");

    // ========================================
    // LOAD ASSETS
    // ========================================

    const loadAssets = useCallback(
        async (
            searchValue = "",
            statusValue = "",
            categoryValue = ""
        ) => {
            setLoading(true);

            try {
                const params = new URLSearchParams();

                if (searchValue.trim()) {
                    params.set("search", searchValue.trim());
                }

                if (statusValue) {
                    params.set("status", statusValue);
                }

                if (categoryValue) {
                    params.set("categoryId", categoryValue);
                }

                const query = params.toString();

                const response = await fetch(
                    `/api/admin/inventory/assets${query ? `?${query}` : ""}`,
                    { cache: "no-store" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    setSuccess(false);
                    setMessage(data.message || "Unable to load IT assets.");
                    return;
                }

                setAssets(data.assets || []);
            } catch (error) {
                console.error("Load assets error:", error);
                setSuccess(false);
                setMessage("Unable to connect to server.");
            } finally {
                setLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        void loadAssets();
    }, [loadAssets]);

    // ========================================
    // KPI COUNTS
    // ========================================

    const assignedCount = useMemo(
        () => assets.filter((a) => a.asset_status === "ASSIGNED").length,
        [assets]
    );

    const inStockCount = useMemo(
        () => assets.filter((a) => a.asset_status === "IN_STOCK").length,
        [assets]
    );

    const serviceCount = useMemo(
        () => assets.filter((a) => a.asset_status === "UNDER_SERVICE").length,
        [assets]
    );

    const pendingCount = useMemo(
        () =>
            assets.filter(
                (a) => a.asset_status === "PENDING_VERIFICATION"
            ).length,
        [assets]
    );

    // ========================================
    // FORM HELPERS
    // ========================================

    function updateField(field: keyof FormData, value: string) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    function renderField(field: FieldConfig) {
        return (
            <div key={field.key}>
                <label htmlFor={`asset-${field.key}`} className={labelClass}>
                    {field.label}
                </label>

                <input
                    id={`asset-${field.key}`}
                    type={field.type || "text"}
                    value={form[field.key]}
                    onChange={(event) =>
                        updateField(field.key, event.target.value)
                    }
                    placeholder={field.placeholder}
                    className={inputClass}
                />
            </div>
        );
    }

    // ========================================
    // CREATE ASSET
    // ========================================

    async function createAsset(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!form.assetCode.trim()) {
            setSuccess(false);
            setMessage("Asset ID / Asset Code is required.");
            return;
        }

        if (!form.categoryId) {
            setSuccess(false);
            setMessage("Please select an asset category.");
            return;
        }

        setProcessing(true);
        setMessage("");

        try {
            const response = await fetch("/api/admin/inventory/assets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                setSuccess(false);
                setMessage(data.message || "Unable to create IT asset.");
                return;
            }

            setSuccess(true);
            setMessage(data.message || "IT asset created successfully.");

            setForm(emptyForm);
            setShowAddForm(false);

            await loadAssets(search, statusFilter, categoryFilter);
        } catch (error) {
            console.error("Create asset error:", error);
            setSuccess(false);
            setMessage("Unable to connect to server.");
        } finally {
            setProcessing(false);
        }
    }

    // ========================================
    // FILTERS
    // ========================================

    async function submitFilter(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        await loadAssets(search, statusFilter, categoryFilter);
    }

    function clearFilter() {
        setSearch("");
        setStatusFilter("");
        setCategoryFilter("");
        void loadAssets();
    }

    // ========================================
    // OPEN VERIFICATION
    // ========================================

    function openVerification(asset: Asset) {
        if (asset.asset_status !== "PENDING_VERIFICATION") return;

        setVerifyAsset(asset);
        setVerifyDecision("IN_STOCK");
        setVerifyRemarks("");
        setVerifyMessage("");
        setVerifyChecks({ ...initialChecks });
    }

    function closeVerification() {
        if (verifying) return;

        setVerifyAsset(null);
        setVerifyMessage("");
    }

    // ========================================
    // SUBMIT VERIFICATION
    // ========================================

    async function submitVerification() {
        if (!verifyAsset || verifying) return;

        if (!Object.values(verifyChecks).every(Boolean)) {
            setVerifyMessage("Complete all four verification checks.");
            return;
        }

        if (verifyRemarks.trim().length < 5) {
            setVerifyMessage(
                "Enter verification remarks (minimum 5 characters)."
            );
            return;
        }

        setVerifying(true);
        setVerifyMessage("");

        try {
            const response = await fetch(
                "/api/admin/inventory/assets/verify",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        assetId: verifyAsset.id,
                        decision: verifyDecision,
                        remarks: verifyRemarks.trim(),
                        ...verifyChecks,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                setVerifyMessage(
                    data.message || "Unable to complete asset verification."
                );
                return;
            }

            const assetCode = verifyAsset.asset_code;

            setVerifyAsset(null);
            setSuccess(true);
            setMessage(
                `${assetCode} verified as ${verifyDecision.replaceAll("_", " ")}.`
            );

            await loadAssets(search, statusFilter, categoryFilter);
        } catch (error) {
            console.error("Verification error:", error);
            setVerifyMessage("Unable to contact verification service.");
        } finally {
            setVerifying(false);
        }
    }

    // ========================================
    // UI
    // ========================================

    return (
        <>
            {/* HEADER */}

            <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                        IT Assets
                    </h2>

                    <div className="mt-2 h-[3px] w-20 bg-[#d4af37]" />

                    <p className="mt-3 text-gray-600">
                        Register, verify and manage IT equipment and device information.
                    </p>
                </div>

                <div className="flex flex-wrap gap-3">
                    <Link
                        href="/admin/inventory"
                        className="border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700 hover:border-[#d4af37]"
                    >
                        ← Inventory Dashboard
                    </Link>

                    <button
                        type="button"
                        onClick={() => {
                            setShowAddForm((previous) => !previous);
                            setMessage("");
                        }}
                        className="bg-[#d4af37] px-5 py-3 text-sm font-bold text-black hover:bg-[#b99625]"
                    >
                        {showAddForm ? "Close Form" : "+ Add IT Asset"}
                    </button>
                </div>
            </div>

            {/* KPI CARDS */}

            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {[
                    {
                        label: "Displayed Assets",
                        count: assets.length,
                        color: "border-[#d4af37]",
                        text: "text-gray-900",
                    },
                    {
                        label: "Pending Verification",
                        count: pendingCount,
                        color: "border-amber-500",
                        text: "text-amber-700",
                    },
                    {
                        label: "Assigned",
                        count: assignedCount,
                        color: "border-green-600",
                        text: "text-green-600",
                    },
                    {
                        label: "In Stock",
                        count: inStockCount,
                        color: "border-blue-500",
                        text: "text-blue-600",
                    },
                    {
                        label: "Under Service",
                        count: serviceCount,
                        color: "border-orange-500",
                        text: "text-orange-600",
                    },
                ].map((item) => (
                    <div
                        key={item.label}
                        className={`border-l-[3px] ${item.color} bg-white p-5 shadow-sm`}
                    >
                        <p className="text-xs font-semibold uppercase text-gray-500">
                            {item.label}
                        </p>
                        <p className={`mt-2 text-3xl font-bold ${item.text}`}>
                            {item.count}
                        </p>
                    </div>
                ))}
            </div>

            {/* MESSAGE */}

            {message && (
                <div
                    role="status"
                    className={`mb-6 border px-4 py-3 text-sm font-semibold ${success
                            ? "border-green-300 bg-green-50 text-green-700"
                            : "border-red-300 bg-red-50 text-red-700"
                        }`}
                >
                    {message}
                </div>
            )}

            {/* ADD ASSET FORM */}

            {showAddForm && (
                <section className="mb-7 border border-gray-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900">
                        Add IT Asset
                    </h3>

                    <p className="mt-1 text-sm text-gray-500">
                        Register a physical IT device in the central inventory.
                    </p>

                    <form onSubmit={createAsset} className="mt-6">
                        {/* BASIC INFORMATION */}

                        <h4 className="mb-4 border-b border-gray-200 pb-2 font-bold">
                            Asset Information
                        </h4>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            <div>
                                <label className={labelClass}>
                                    Asset ID / Code *
                                </label>
                                <input
                                    required
                                    value={form.assetCode}
                                    onChange={(e) =>
                                        updateField("assetCode", e.target.value)
                                    }
                                    placeholder="e.g. ATG-PC-0001"
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>
                                    Device Type *
                                </label>
                                <select
                                    required
                                    value={form.categoryId}
                                    onChange={(e) =>
                                        updateField("categoryId", e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="">Select type</option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.category_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {renderField({
                                key: "brand",
                                label: "Brand",
                                placeholder: "HP / Dell / Lenovo",
                            })}

                            {renderField({
                                key: "model",
                                label: "Model",
                            })}

                            {renderField({
                                key: "serialNumber",
                                label: "Serial Number",
                            })}

                            <div>
                                <label className={labelClass}>
                                    Asset Status
                                </label>
                                <select
                                    value={form.assetStatus}
                                    onChange={(e) =>
                                        updateField("assetStatus", e.target.value)
                                    }
                                    className={inputClass}
                                >
                                    <option value="IN_STOCK">IN STOCK</option>
                                    <option value="UNDER_SERVICE">UNDER SERVICE</option>
                                    <option value="RETIRED">RETIRED</option>
                                    <option value="DISPOSED">DISPOSED</option>
                                    <option value="LOST">LOST</option>
                                </select>
                            </div>

                            {renderField({
                                key: "purchaseDate",
                                label: "Purchase Date",
                                type: "date",
                            })}

                            {renderField({
                                key: "remarks",
                                label: "Remarks",
                            })}
                        </div>

                        {/* COMPUTER INFORMATION */}

                        <h4 className="mb-4 mt-7 border-b border-gray-200 pb-2 font-bold">
                            Computer / System Information
                        </h4>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            {computerFields.map(renderField)}
                        </div>

                        {/* MAINTENANCE */}

                        <h4 className="mb-4 mt-7 border-b border-gray-200 pb-2 font-bold">
                            Maintenance & Backup
                        </h4>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            {maintenanceFields.map(renderField)}
                        </div>

                        {/* WARRANTY */}

                        <h4 className="mb-4 mt-7 border-b border-gray-200 pb-2 font-bold">
                            Warranty Information
                        </h4>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            {renderField({
                                key: "warrantyStart",
                                label: "Warranty Start",
                                type: "date",
                            })}

                            {renderField({
                                key: "warrantyEnd",
                                label: "Warranty End",
                                type: "date",
                            })}
                        </div>

                        <div className="mt-7 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setForm(emptyForm);
                                    setShowAddForm(false);
                                }}
                                className="h-11 border border-gray-300 bg-white px-6 font-semibold text-gray-700"
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                disabled={processing}
                                className="h-11 bg-[#111111] px-7 font-bold text-white hover:bg-[#292929] disabled:opacity-50"
                            >
                                {processing ? "Saving..." : "Save IT Asset"}
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {/* SEARCH / FILTER */}

            <section className="mb-5 bg-white p-4 shadow-sm">
                <form
                    onSubmit={submitFilter}
                    className="grid gap-3 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto_auto]"
                >
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search Asset ID, brand, model or serial..."
                        className={inputClass}
                    />

                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className={inputClass}
                    >
                        <option value="">All Device Types</option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {category.category_name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className={inputClass}
                    >
                        <option value="">All Status</option>
                        <option value="PENDING_VERIFICATION">
                            Pending Verification
                        </option>
                        <option value="IN_STOCK">In Stock</option>
                        <option value="ASSIGNED">Assigned</option>
                        <option value="UNDER_SERVICE">Under Service</option>
                        <option value="RETIRED">Retired</option>
                        <option value="DISPOSED">Disposed</option>
                        <option value="LOST">Lost</option>
                    </select>

                    <button
                        type="submit"
                        className="h-11 bg-[#111111] px-6 text-sm font-bold text-white hover:bg-[#292929]"
                    >
                        Search
                    </button>

                    <button
                        type="button"
                        onClick={clearFilter}
                        className="h-11 border border-gray-300 bg-white px-6 text-sm font-semibold text-gray-700"
                    >
                        Clear
                    </button>
                </form>
            </section>

            {/* ASSET TABLE */}

            <section className="overflow-hidden border border-gray-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1550px]">
                        <thead className="bg-[#1a1a1a] text-white">
                            <tr>
                                {[
                                    "Asset ID",
                                    "Device Type",
                                    "Brand / Model",
                                    "Serial Number",
                                    "System",
                                    "Assigned To",
                                    "Warranty",
                                    "Status",
                                    "Action",
                                ].map((heading) => (
                                    <th
                                        key={heading}
                                        className="px-4 py-4 text-left text-sm"
                                    >
                                        {heading}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan={9}
                                        className="px-4 py-14 text-center text-gray-500"
                                    >
                                        Loading IT assets...
                                    </td>
                                </tr>
                            ) : assets.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={9}
                                        className="px-4 py-14 text-center text-gray-500"
                                    >
                                        No IT assets found.
                                    </td>
                                </tr>
                            ) : (
                                assets.map((asset) => {
                                    const warranty = warrantyStatus(asset.warranty_end);

                                    return (
                                        <tr
                                            key={asset.id}
                                            className="border-b border-gray-200 align-top hover:bg-gray-50"
                                        >
                                            {/* ASSET ID */}

                                            <td className="whitespace-nowrap px-4 py-4">
                                                <p className="font-bold text-gray-900">
                                                    {asset.asset_code}
                                                </p>
                                            </td>

                                            {/* CATEGORY */}

                                            <td className="px-4 py-4 text-sm text-gray-700">
                                                {asset.category_name}
                                            </td>

                                            {/* BRAND / MODEL */}

                                            <td className="px-4 py-4">
                                                <p className="text-sm font-semibold text-gray-900">
                                                    {asset.brand || "—"}
                                                </p>

                                                {asset.model && (
                                                    <p className="mt-1 text-xs text-gray-500">
                                                        {asset.model}
                                                    </p>
                                                )}
                                            </td>

                                            {/* SERIAL */}

                                            <td className="px-4 py-4 text-sm text-gray-700">
                                                {asset.serial_number || "—"}
                                            </td>

                                            {/* SYSTEM */}

                                            <td className="px-4 py-4">
                                                {asset.processor && (
                                                    <p className="text-xs text-gray-700">
                                                        CPU: {asset.processor}
                                                    </p>
                                                )}

                                                {asset.ram_version && (
                                                    <p className="mt-1 text-xs text-gray-600">
                                                        RAM: {asset.ram_version}
                                                    </p>
                                                )}

                                                {asset.storage_info && (
                                                    <p className="mt-1 text-xs text-gray-600">
                                                        Storage: {asset.storage_info}
                                                    </p>
                                                )}

                                                {!asset.processor &&
                                                    !asset.ram_version &&
                                                    !asset.storage_info && (
                                                        <span className="text-sm text-gray-400">
                                                            —
                                                        </span>
                                                    )}
                                            </td>

                                            {/* ASSIGNED USER */}

                                            <td className="px-4 py-4">
                                                {asset.assigned_user_id ? (
                                                    <>
                                                        <p className="text-sm font-semibold text-gray-900">
                                                            {asset.assigned_user_name}
                                                        </p>

                                                        <p className="mt-1 text-xs text-gray-500">
                                                            {asset.assigned_employee_id ||
                                                                "No Employee ID"}
                                                        </p>

                                                        {asset.assigned_department && (
                                                            <p className="mt-1 text-xs text-gray-500">
                                                                {asset.assigned_department}
                                                            </p>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-sm text-gray-400">
                                                        Not Assigned
                                                    </span>
                                                )}
                                            </td>

                                            {/* WARRANTY */}

                                            <td className="px-4 py-4">
                                                <p className={warranty.className}>
                                                    {warranty.label}
                                                </p>

                                                {asset.warranty_end && (
                                                    <p className="mt-1 text-xs text-gray-500">
                                                        Until {prettyDate(asset.warranty_end)}
                                                    </p>
                                                )}
                                            </td>

                                            {/* STATUS */}

                                            <td className="px-4 py-4">
                                                <span
                                                    className={`inline-block border px-3 py-1 text-xs font-semibold ${statusStyle(
                                                        asset.asset_status
                                                    )}`}
                                                >
                                                    {asset.asset_status.replaceAll("_", " ")}
                                                </span>
                                            </td>

                                            {/* ACTION */}

                                            <td className="px-4 py-4">
                                                {asset.asset_status ===
                                                    "PENDING_VERIFICATION" ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => openVerification(asset)}
                                                        className="whitespace-nowrap rounded bg-[#d4af37] px-4 py-2 text-xs font-bold text-black hover:bg-[#b99625]"
                                                    >
                                                        IT Verify
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-gray-400">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* ===================================== */}
            {/* IT VERIFICATION DIALOG                */}
            {/* ===================================== */}

            {verifyAsset && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="verify-asset-title"
                        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
                    >
                        <h2
                            id="verify-asset-title"
                            className="text-xl font-bold text-[#111111]"
                        >
                            IT Asset Verification
                        </h2>

                        {/* ASSET INFORMATION */}

                        <div className="mt-4 rounded border border-gray-200 bg-gray-50 p-4 text-sm">
                            <p>
                                <strong>Asset ID:</strong> {verifyAsset.asset_code}
                            </p>

                            <p>
                                <strong>Device:</strong> {verifyAsset.category_name}
                            </p>

                            <p>
                                <strong>Brand:</strong> {verifyAsset.brand || "—"}
                            </p>

                            <p>
                                <strong>Model:</strong> {verifyAsset.model || "—"}
                            </p>

                            <p>
                                <strong>Serial:</strong>{" "}
                                {verifyAsset.serial_number || "Not recorded"}
                            </p>
                        </div>

                        {/* CHECKLIST */}

                        <p className="mt-5 text-sm font-bold text-gray-800">
                            Physical Verification Checklist
                        </p>

                        {(
                            [
                                [
                                    "serialConfirmed",
                                    "Serial / equipment identity verified",
                                ],
                                [
                                    "categoryConfirmed",
                                    "Equipment category verified",
                                ],
                                [
                                    "locationConfirmed",
                                    "Physical location confirmed",
                                ],
                                [
                                    "physicalChecked",
                                    "Physical condition inspected",
                                ],
                            ] as const
                        ).map(([key, label]) => (
                            <label
                                key={key}
                                className="mt-3 flex items-center gap-3 text-sm text-gray-800"
                            >
                                <input
                                    type="checkbox"
                                    checked={verifyChecks[key]}
                                    onChange={(event) =>
                                        setVerifyChecks((previous) => ({
                                            ...previous,
                                            [key]: event.target.checked,
                                        }))
                                    }
                                />
                                {label}
                            </label>
                        ))}

                        {/* DECISION */}

                        <label
                            htmlFor="verify-decision"
                            className="mt-5 block text-sm font-bold text-gray-800"
                        >
                            Verification Decision
                        </label>

                        <select
                            id="verify-decision"
                            value={verifyDecision}
                            onChange={(event) =>
                                setVerifyDecision(
                                    event.target.value as
                                    | "IN_STOCK"
                                    | "UNDER_SERVICE"
                                )
                            }
                            className="mt-2 w-full rounded border border-gray-300 bg-white p-3 text-sm"
                        >
                            <option value="IN_STOCK">
                                Approved — In Stock
                            </option>

                            <option value="UNDER_SERVICE">
                                Requires Service
                            </option>
                        </select>

                        {/* REMARKS */}

                        <label
                            htmlFor="verify-remarks"
                            className="mt-4 block text-sm font-bold text-gray-800"
                        >
                            Verification Remarks
                        </label>

                        <textarea
                            id="verify-remarks"
                            rows={3}
                            maxLength={5000}
                            value={verifyRemarks}
                            onChange={(event) =>
                                setVerifyRemarks(event.target.value)
                            }
                            placeholder="Inspection findings, location and asset condition..."
                            className="mt-2 w-full rounded border border-gray-300 p-3 text-sm"
                        />

                        {/* ERROR */}

                        {verifyMessage && (
                            <p
                                role="alert"
                                className="mt-3 text-sm font-semibold text-red-600"
                            >
                                {verifyMessage}
                            </p>
                        )}

                        {/* ACTION BUTTONS */}

                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                disabled={verifying}
                                onClick={closeVerification}
                                className="rounded border border-gray-300 px-5 py-3 text-sm font-semibold disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                disabled={verifying}
                                onClick={submitVerification}
                                className="rounded bg-[#111111] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                            >
                                {verifying
                                    ? "Verifying..."
                                    : "Confirm Verification"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </>
    );
}
