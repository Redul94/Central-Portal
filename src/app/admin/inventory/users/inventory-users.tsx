
"use client";

import Link from "next/link";
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type FormEvent,
} from "react";

// ==========================================
// TYPES
// ==========================================

type PortalUser = {
    id: number;
    employee_id: string;
    full_name: string;
    designation: string;
    department: string;
    official_email: string;
};

type InventoryUser = {
    id: number;
    portal_user_id: number | null;
    employee_id: string | null;
    full_name: string;
    designation: string | null;
    department: string | null;
    mobile_no: string | null;
    user_location: string | null;
    category: string | null;
    user_training_status: string | null;
    service_ensured_by: string | null;
    it_concern: string | null;
    acknowledge_to_concern_department: string | null;
    remarks: string | null;
    computer_schedule_maintenance: string | null;
    ups_battery_replacement_date: string | null;
    data_backup_method: string | null;
    concern_it_engineer: string | null;
    user_signature_note: string | null;
    portal_email: string | null;
    portal_account_status: string | null;
    assigned_asset_count: number;
};

type Props = {
    portalUsers: PortalUser[];
};

type UserForm = {
    portalUserId: string;
    employeeId: string;
    fullName: string;
    designation: string;
    department: string;
    mobileNo: string;
    userLocation: string;
    category: string;
    userTrainingStatus: string;
    serviceEnsuredBy: string;
    itConcern: string;
    acknowledgeToConcernDepartment: string;
    remarks: string;
    computerScheduleMaintenance: string;
    upsBatteryReplacementDate: string;
    dataBackupMethod: string;
    concernItEngineer: string;
    userSignatureNote: string;
};

// ==========================================
// DEFAULT FORM
// ==========================================

const emptyForm: UserForm = {
    portalUserId: "",
    employeeId: "",
    fullName: "",
    designation: "",
    department: "",
    mobileNo: "",
    userLocation: "",
    category: "",
    userTrainingStatus: "",
    serviceEnsuredBy: "",
    itConcern: "",
    acknowledgeToConcernDepartment: "",
    remarks: "",
    computerScheduleMaintenance: "",
    upsBatteryReplacementDate: "",
    dataBackupMethod: "",
    concernItEngineer: "",
    userSignatureNote: "",
};

type FieldKey = Exclude<
    keyof UserForm,
    "portalUserId"
>;

type FieldConfig = {
    key: FieldKey;
    label: string;
    type?: "text" | "date" | "textarea";
    required?: boolean;
    placeholder?: string;
};

const fields: FieldConfig[] = [
    {
        key: "employeeId",
        label: "Employee ID",
    },
    {
        key: "fullName",
        label: "User Name",
        required: true,
    },
    {
        key: "designation",
        label: "Designation",
    },
    {
        key: "department",
        label: "Department",
    },
    {
        key: "mobileNo",
        label: "Mobile Number",
    },
    {
        key: "userLocation",
        label: "User Location",
    },
    {
        key: "category",
        label: "Category",
    },
    {
        key: "userTrainingStatus",
        label: "User Training Status",
    },
    {
        key: "serviceEnsuredBy",
        label: "Service Ensured By",
    },
    {
        key: "itConcern",
        label: "IT Concern",
    },
    {
        key: "acknowledgeToConcernDepartment",
        label: "Acknowledgement to Concern Department",
    },
    {
        key: "computerScheduleMaintenance",
        label: "Computer Scheduled Maintenance",
        type: "date",
    },
    {
        key: "upsBatteryReplacementDate",
        label: "UPS Battery Replacement Date",
        type: "date",
    },
    {
        key: "dataBackupMethod",
        label: "Data Backup Method",
    },
    {
        key: "concernItEngineer",
        label: "Concern IT Engineer",
    },
    {
        key: "userSignatureNote",
        label: "User Signature Note",
    },
    {
        key: "remarks",
        label: "Remarks",
        type: "textarea",
    },
];

// ==========================================
// STYLES
// ==========================================

const inputClass =
    "w-full border border-gray-300 bg-white px-3 py-3 " +
    "text-sm text-gray-900 outline-none " +
    "placeholder:text-gray-400 focus:border-[#d4af37]";

const labelClass =
    "mb-2 block text-sm font-semibold text-gray-700";

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function InventoryUsers({
    portalUsers,
}: Props) {
    const [users, setUsers] = useState<InventoryUser[]>([]);

    const [
        availablePortalUsers,
        setAvailablePortalUsers,
    ] = useState<PortalUser[]>(portalUsers);

    const [form, setForm] = useState<UserForm>({
        ...emptyForm,
    });

    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [search, setSearch] = useState("");
    const [message, setMessage] = useState("");
    const [success, setSuccess] = useState(false);
    const [showAddForm, setShowAddForm] = useState(false);

    // ======================================
    // LOAD INVENTORY USERS
    // ======================================

    const loadUsers = useCallback(
        async (searchText = "") => {
            try {
                setLoading(true);

                const params = new URLSearchParams();

                if (searchText.trim()) {
                    params.set("search", searchText.trim());
                }

                const query = params.toString();

                const response = await fetch(
                    `/api/admin/inventory/users${query ? `?${query}` : ""
                    }`,
                    {
                        cache: "no-store",
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.message ||
                        "Unable to load inventory users."
                    );
                }

                setUsers(
                    Array.isArray(data.users)
                        ? data.users
                        : []
                );
            } catch (error) {
                console.error(error);

                setSuccess(false);
                setMessage(
                    error instanceof Error
                        ? error.message
                        : "Unable to connect to server."
                );
            } finally {
                setLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        void loadUsers();
    }, [loadUsers]);

    // ======================================
    // SUMMARY
    // ======================================

    const linkedUsers = useMemo(
        () =>
            users.filter(
                (user) => user.portal_user_id !== null
            ).length,
        [users]
    );

    const totalAssignedAssets = useMemo(
        () =>
            users.reduce(
                (total, user) =>
                    total +
                    Number(user.assigned_asset_count || 0),
                0
            ),
        [users]
    );

    // ======================================
    // UPDATE FORM FIELD
    // ======================================

    function updateField(
        field: keyof UserForm,
        value: string
    ) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    // ======================================
    // SELECT PORTAL USER
    // ======================================

    function selectPortalUser(value: string) {
        if (!value) {
            setForm((previous) => ({
                ...previous,
                portalUserId: "",
                employeeId: "",
                fullName: "",
                designation: "",
                department: "",
            }));

            return;
        }

        const portalUser = availablePortalUsers.find(
            (user) => String(user.id) === value
        );

        if (!portalUser) {
            return;
        }

        setForm((previous) => ({
            ...previous,
            portalUserId: String(portalUser.id),
            employeeId: portalUser.employee_id || "",
            fullName: portalUser.full_name || "",
            designation: portalUser.designation || "",
            department: portalUser.department || "",
        }));
    }

    // ======================================
    // CREATE INVENTORY USER
    // ======================================

    async function createUser(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (!form.fullName.trim()) {
            setSuccess(false);
            setMessage("User name is required.");
            return;
        }

        setProcessing(true);
        setSuccess(false);
        setMessage("");

        try {
            const response = await fetch(
                "/api/admin/inventory/users",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(form),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message ||
                    "Unable to create inventory user."
                );
            }

            setSuccess(true);
            setMessage(
                data.message ||
                "Inventory user created successfully."
            );

            if (form.portalUserId) {
                setAvailablePortalUsers((previous) =>
                    previous.filter(
                        (user) =>
                            String(user.id) !==
                            form.portalUserId
                    )
                );
            }

            setForm({ ...emptyForm });
            setShowAddForm(false);

            await loadUsers(search);
        } catch (error) {
            console.error(error);

            setSuccess(false);
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to save inventory user."
            );
        } finally {
            setProcessing(false);
        }
    }

    // ======================================
    // SEARCH
    // ======================================

    async function submitSearch(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();
        await loadUsers(search);
    }

    function clearSearch() {
        setSearch("");
        void loadUsers();
    }

    // ======================================
    // RENDER
    // ======================================

    return (
        <>
            {/* PAGE TITLE */}

            <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                        Inventory Users
                    </h2>

                    <div className="mt-2 h-[3px] w-20 bg-[#d4af37]" />

                    <p className="mt-3 text-gray-600">
                        Manage employee inventory, device
                        ownership and IT-related information.
                    </p>
                </div>

                <div className="flex flex-wrap gap-3">
                    <Link
                        href="/admin/inventory"
                        className="border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700 hover:border-[#d4af37]"
                    >
                        Back to Inventory
                    </Link>

                    <button
                        type="button"
                        onClick={() => {
                            setShowAddForm((previous) => !previous);
                            setMessage("");
                        }}
                        className="bg-[#d4af37] px-5 py-3 text-sm font-bold text-black hover:bg-[#b99625]"
                    >
                        {showAddForm
                            ? "Close Form"
                            : "+ Add Inventory User"}
                    </button>
                </div>
            </div>

            {/* SUMMARY CARDS */}

            <div className="mb-6 grid gap-4 md:grid-cols-3">
                {[
                    {
                        label: "Inventory Users",
                        value: users.length,
                        color: "border-[#d4af37]",
                    },
                    {
                        label: "Linked Portal Users",
                        value: linkedUsers,
                        color: "border-green-600",
                    },
                    {
                        label: "Assigned Assets",
                        value: totalAssignedAssets,
                        color: "border-blue-500",
                    },
                ].map((item) => (
                    <div
                        key={item.label}
                        className={`border-l-[3px] ${item.color} bg-white p-5 shadow-sm`}
                    >
                        <p className="text-xs font-semibold uppercase text-gray-500">
                            {item.label}
                        </p>

                        <p className="mt-2 text-3xl font-bold text-gray-900">
                            {item.value}
                        </p>
                    </div>
                ))}
            </div>

            {/* MESSAGES */}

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

            {/* ADD EMPLOYEE FORM */}

            {showAddForm && (
                <section className="mb-7 border border-gray-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900">
                        Add Inventory User
                    </h3>

                    <p className="mt-1 text-sm text-gray-500">
                        Select an active Portal account to use
                        its official identity, or enter employee
                        information manually.
                    </p>

                    <form
                        onSubmit={createUser}
                        className="mt-6 space-y-6"
                    >
                        {/* PORTAL ACCOUNT */}

                        <div>
                            <label
                                htmlFor="portal-user"
                                className={labelClass}
                            >
                                Link Portal User
                            </label>

                            <select
                                id="portal-user"
                                value={form.portalUserId}
                                onChange={(event) =>
                                    selectPortalUser(
                                        event.target.value
                                    )
                                }
                                className={inputClass}
                            >
                                <option value="">
                                    No Portal Account / Manual Entry
                                </option>

                                {availablePortalUsers.map(
                                    (user) => (
                                        <option
                                            key={user.id}
                                            value={user.id}
                                        >
                                            {user.employee_id}
                                            {" - "}
                                            {user.full_name}
                                        </option>
                                    )
                                )}
                            </select>
                        </div>

                        {/* EMPLOYEE INFORMATION */}

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            {fields.map((field) => {
                                const isIdentityField =
                                    field.key === "employeeId" ||
                                    field.key === "fullName";

                                const readOnly =
                                    isIdentityField &&
                                    Boolean(form.portalUserId);

                                const commonClass =
                                    `${inputClass} ${readOnly
                                        ? "bg-gray-100 cursor-not-allowed"
                                        : ""
                                    }`;

                                return (
                                    <div
                                        key={field.key}
                                        className={
                                            field.type === "textarea"
                                                ? "md:col-span-2 xl:col-span-4"
                                                : ""
                                        }
                                    >
                                        <label
                                            htmlFor={field.key}
                                            className={labelClass}
                                        >
                                            {field.label}
                                            {field.required ? " *" : ""}
                                        </label>

                                        {field.type === "textarea" ? (
                                            <textarea
                                                id={field.key}
                                                value={form[field.key]}
                                                onChange={(event) =>
                                                    updateField(
                                                        field.key,
                                                        event.target.value
                                                    )
                                                }
                                                rows={3}
                                                className={commonClass}
                                            />
                                        ) : (
                                            <input
                                                id={field.key}
                                                type={
                                                    field.type === "date"
                                                        ? "date"
                                                        : "text"
                                                }
                                                value={form[field.key]}
                                                onChange={(event) =>
                                                    updateField(
                                                        field.key,
                                                        event.target.value
                                                    )
                                                }
                                                required={field.required}
                                                readOnly={readOnly}
                                                placeholder={
                                                    field.placeholder ||
                                                    field.label
                                                }
                                                className={commonClass}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* ACTION BUTTONS */}

                        <div className="flex flex-wrap justify-end gap-3 border-t border-gray-200 pt-5">
                            <button
                                type="button"
                                onClick={() => {
                                    setForm({ ...emptyForm });
                                    setShowAddForm(false);
                                }}
                                className="border border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700"
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                disabled={processing}
                                className="bg-[#111111] px-7 py-3 font-bold text-white hover:bg-[#292929] disabled:opacity-50"
                            >
                                {processing
                                    ? "Saving..."
                                    : "Save Inventory User"}
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {/* SEARCH */}

            <section className="mb-5 bg-white p-4 shadow-sm">
                <form
                    onSubmit={submitSearch}
                    className="flex flex-wrap gap-3"
                >
                    <input
                        type="text"
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                        placeholder="Search Employee ID, name, department, designation, mobile or location..."
                        className={`${inputClass} min-w-[260px] flex-1`}
                    />

                    <button
                        type="submit"
                        className="bg-[#111111] px-6 py-3 text-sm font-bold text-white"
                    >
                        Search
                    </button>

                    <button
                        type="button"
                        onClick={clearSearch}
                        className="border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-700"
                    >
                        Clear
                    </button>
                </form>
            </section>

            {/* EMPLOYEE TABLE */}

            <section className="overflow-hidden border border-gray-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1200px]">
                        <thead className="bg-[#1a1a1a] text-white">
                            <tr>
                                {[
                                    "Employee ID",
                                    "User Name",
                                    "Designation",
                                    "Department",
                                    "Mobile",
                                    "Location",
                                    "Portal",
                                    "Assets",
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
                                        colSpan={8}
                                        className="px-4 py-14 text-center text-gray-500"
                                    >
                                        Loading inventory users...
                                    </td>
                                </tr>
                            ) : users.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="px-4 py-14 text-center text-gray-500"
                                    >
                                        No inventory users found.
                                    </td>
                                </tr>
                            ) : (
                                users.map((user) => (
                                    <tr
                                        key={user.id}
                                        className="border-b border-gray-200 hover:bg-gray-50"
                                    >
                                        <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-gray-700">
                                            {user.employee_id || "—"}
                                        </td>

                                        <td className="px-4 py-4">
                                            <p className="font-semibold text-gray-900">
                                                {user.full_name}
                                            </p>

                                            {user.portal_email && (
                                                <p className="mt-1 text-xs text-gray-500">
                                                    {user.portal_email}
                                                </p>
                                            )}
                                        </td>

                                        <td className="px-4 py-4 text-sm text-gray-700">
                                            {user.designation || "—"}
                                        </td>

                                        <td className="px-4 py-4 text-sm text-gray-700">
                                            {user.department || "—"}
                                        </td>

                                        <td className="px-4 py-4 text-sm text-gray-700">
                                            {user.mobile_no || "—"}
                                        </td>

                                        <td className="px-4 py-4 text-sm text-gray-700">
                                            {user.user_location || "—"}
                                        </td>

                                        <td className="px-4 py-4">
                                            {user.portal_user_id !== null ? (
                                                <span className="border border-green-300 bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                                                    LINKED
                                                </span>
                                            ) : (
                                                <span className="border border-gray-300 bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                                                    NOT LINKED
                                                </span>
                                            )}
                                        </td>

                                        <td className="px-4 py-4 text-center">
                                            <span className="bg-[#fff8df] px-3 py-1 text-sm font-bold text-gray-900">
                                                {user.assigned_asset_count || 0}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
