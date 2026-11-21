
"use client";

import Link from "next/link";
import {
    ChangeEvent,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";

// ======================================================
// TYPES & CONSTANTS
// ======================================================

type FieldName =
    | "dept_issue"
    | "sub_section"
    | "priority"
    | "job_description"
    | "responsible_persons"
    | "action_time"
    | "weekly_progress"
    | "cumulative_progress"
    | "recovery_plan";

type JobFields = Record<FieldName, string>;

type Job = JobFields & {
    id: number;
    source_row: number;
    report_date: string;
};

type GroupedJob = {
    job: Job;
    deptSpan: number;
    sectionSpan: number;
};

type RGB = readonly [number, number, number];

const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [217, 217, 217];
const RED: RGB = [255, 0, 0];
const YELLOW: RGB = [255, 255, 0];
const GREEN: RGB = [0, 176, 80];
const BLUE: RGB = [0, 100, 190];

const columns: {
    key: FieldName;
    label: string;
}[] = [
        { key: "dept_issue", label: "Dept / Issue" },
        { key: "sub_section", label: "SUB Section" },
        { key: "priority", label: "Priority" },
        { key: "job_description", label: "Description of Jobs" },
        { key: "responsible_persons", label: "Responsible Persons" },
        { key: "action_time", label: "Action Time" },
        { key: "weekly_progress", label: "Weekly Progress Status %" },
        { key: "cumulative_progress", label: "Cumulative Progress Status %" },
        {
            key: "recovery_plan",
            label: "Reasons for Target Behind With Recovery Action Plan",
        },
    ];

const blank: JobFields = {
    dept_issue: "",
    sub_section: "",
    priority: "",
    job_description: "",
    responsible_persons: "",
    action_time: "",
    weekly_progress: "",
    cumulative_progress: "",
    recovery_plan: "",
};

const notes = [
    "* Jobs done and submitted to MD for approval need not to be in the list",
    "* Study papers needed to be kept as ref even after the job has completed.",
    "* The lists to be updated every week",
    "* Make sure the data is authentic.",
];

const inputClass =
    "w-full rounded border border-gray-300 bg-white " +
    "px-3 py-2 text-sm text-[#111111] " +
    "placeholder:text-gray-500 outline-none " +
    "focus:border-[#d4af37]";

// ======================================================
// DATE HELPERS
// ======================================================

function isValidReportDate(value: string): boolean {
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

function parseDate(value: string): number | null {
    const match = value.trim().match(
        /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/
    );

    if (!match) return null;

    const day = Number(match[1]);
    const month = Number(match[2]);
    const rawYear = Number(match[3]);
    const year =
        match[3].length === 2 ? 2000 + rawYear : rawYear;

    const timestamp = Date.UTC(year, month - 1, day);
    const date = new Date(timestamp);

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return null;
    }

    return timestamp;
}

function calculateTotalDays(value: string): number | null {
    const dates = String(value).match(
        /\b\d{1,2}[-/]\d{1,2}[-/](?:\d{4}|\d{2})\b/g
    );

    if (!dates || dates.length < 2) return null;

    const start = parseDate(dates[0]);
    const finish = parseDate(dates[1]);

    if (start === null || finish === null) return null;

    const days = Math.round((finish - start) / 86400000);

    return days >= 0 ? days : null;
}

function actionTimeDisplay(value: string): string {
    const original = String(value || "")
        .split(/\r?\n/)
        .filter(
            (line) =>
                !/^\s*c\)\s*Total\s*Days\b/i.test(line)
        )
        .join("\n")
        .trim();

    if (!original) return "";

    const days = calculateTotalDays(original);

    return (
        original +
        "\n" +
        (days === null
            ? "c) Total Days: -"
            : `c) Total Days: ${days}`)
    );
}

function displayCell(job: Job, key: FieldName): string {
    return key === "action_time"
        ? actionTimeDisplay(job.action_time)
        : String(job[key] || "");
}

// ======================================================
// GROUPING
// ======================================================

function normalize(value: string): string {
    return String(value || "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function sortAndGroup(source: Job[]): GroupedJob[] {
    const deptOrder = new Map<string, number>();
    const sectionOrder = new Map<string, number>();

    source.forEach((job, index) => {
        const dept = normalize(job.dept_issue);
        const sectionKey =
            `${dept}\u0000${normalize(job.sub_section)}`;

        if (!deptOrder.has(dept)) {
            deptOrder.set(dept, index);
        }

        if (!sectionOrder.has(sectionKey)) {
            sectionOrder.set(sectionKey, index);
        }
    });

    const sorted = source
        .map((job, index) => ({ job, index }))
        .sort((a, b) => {
            const deptA = normalize(a.job.dept_issue);
            const deptB = normalize(b.job.dept_issue);

            const deptDiff =
                (deptOrder.get(deptA) ?? 0) -
                (deptOrder.get(deptB) ?? 0);

            if (deptDiff !== 0) return deptDiff;

            const sectionA =
                `${deptA}\u0000${normalize(a.job.sub_section)}`;
            const sectionB =
                `${deptB}\u0000${normalize(b.job.sub_section)}`;

            const sectionDiff =
                (sectionOrder.get(sectionA) ?? 0) -
                (sectionOrder.get(sectionB) ?? 0);

            return sectionDiff || a.index - b.index;
        })
        .map(({ job }) => job);

    const result: GroupedJob[] = sorted.map((job) => ({
        job,
        deptSpan: 0,
        sectionSpan: 0,
    }));

    for (let i = 0; i < sorted.length;) {
        const dept = normalize(sorted[i].dept_issue);
        let deptEnd = i + 1;

        while (
            deptEnd < sorted.length &&
            normalize(sorted[deptEnd].dept_issue) === dept
        ) {
            deptEnd++;
        }

        result[i].deptSpan = deptEnd - i;

        for (let j = i; j < deptEnd;) {
            const section = normalize(sorted[j].sub_section);
            let sectionEnd = j + 1;

            while (
                sectionEnd < deptEnd &&
                normalize(sorted[sectionEnd].sub_section) === section
            ) {
                sectionEnd++;
            }

            result[j].sectionSpan = sectionEnd - j;
            j = sectionEnd;
        }

        i = deptEnd;
    }

    return result;
}

function priorityClass(value: string): string {
    switch (value.trim()) {
        case "1":
            return "bg-red-600 text-white";
        case "2":
            return "bg-yellow-300 text-black";
        case "3":
            return "bg-green-600 text-white";
        default:
            return "bg-white text-black";
    }
}

// ======================================================
// EXCEL CELL HELPER
// ======================================================

function excelCell(
    sheet: XLSX.WorkSheet,
    row: number,
    col: number
): string {
    let address = XLSX.utils.encode_cell({ r: row, c: col });
    let cell = sheet[address];

    if (!cell || cell.v == null) {
        const merge = (sheet["!merges"] || []).find(
            (m) =>
                row >= m.s.r &&
                row <= m.e.r &&
                col >= m.s.c &&
                col <= m.e.c
        );

        if (merge) {
            address = XLSX.utils.encode_cell({
                r: merge.s.r,
                c: merge.s.c,
            });

            cell = sheet[address];
        }
    }

    return cell?.v == null
        ? ""
        : XLSX.utils.format_cell(cell);
}

// ======================================================
// PAGE
// ======================================================

export default function PendingListPage() {
    const [jobs, setJobs] = useState<Job[]>([]);
    const [canEdit, setCanEdit] = useState(false);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    const [search, setSearch] = useState("");
    const [priorityFilter, setPriorityFilter] = useState("");

    const [message, setMessage] = useState("");

    // Current saved date and unsaved input date.
    const [reportDate, setReportDate] =
        useState("29.09.2026");

    const [dateInput, setDateInput] =
        useState("29.09.2026");

    const [dateEditing, setDateEditing] =
        useState(false);

    const [showEditor, setShowEditor] = useState(false);
    const [editId, setEditId] = useState<number | null>(null);
    const [form, setForm] = useState<JobFields>({ ...blank });

    // ====================================================
    // LOAD DATA
    // ====================================================

    const loadJobs = useCallback(async () => {
        setLoading(true);

        try {
            const response = await fetch("/api/pending-list", {
                cache: "no-store",
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                setMessage(result.message || "Unable to load jobs.");
                return;
            }

            const loaded: Job[] = result.jobs || [];

            setJobs(loaded);
            setCanEdit(Boolean(result.canEdit));

            const savedDate =
                String(result.reportDate || "").trim() ||
                loaded[0]?.report_date ||
                "29.09.2026";

            setReportDate(savedDate);
            setDateInput(savedDate);
        } catch (error) {
            console.error("Pending List load error:", error);
            setMessage("Unable to connect to server.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadJobs();
    }, [loadJobs]);

    // ====================================================
    // FILTER
    // ====================================================

    const filtered = useMemo(() => {
        const query = search.toLowerCase().trim();

        return jobs.filter((job) => {
            const textMatch =
                !query ||
                columns.some((column) =>
                    String(job[column.key] || "")
                        .toLowerCase()
                        .includes(query)
                );

            const priorityMatch =
                !priorityFilter ||
                job.priority.trim() === priorityFilter;

            return textMatch && priorityMatch;
        });
    }, [jobs, search, priorityFilter]);

    const grouped = useMemo(
        () => sortAndGroup(filtered),
        [filtered]
    );

    const countPriority = (value: string) =>
        jobs.filter(
            (job) => job.priority.trim() === value
        ).length;

    // ====================================================
    // API HELPER
    // ====================================================

    async function api(
        method: "POST" | "PATCH" | "DELETE",
        body: object
    ) {
        const response = await fetch("/api/pending-list", {
            method,
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Request failed.");
        }

        return result;
    }

    // ====================================================
    // SAVE REPORT DATE
    // ====================================================

    async function saveReportDate() {
        if (!canEdit || busy) return;

        const newDate = dateInput.trim();

        if (!isValidReportDate(newDate)) {
            setMessage("Enter a valid Report Date: DD.MM.YYYY");
            return;
        }

        setBusy(true);
        setMessage("");

        try {
            const result = await api("PATCH", {
                action: "update_report_date",
                report_date: newDate,
            });

            setReportDate(result.report_date || newDate);
            setDateInput(result.report_date || newDate);
            setDateEditing(false);

            setMessage("Report date saved successfully.");

            await loadJobs();
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to save Report Date."
            );
        } finally {
            setBusy(false);
        }
    }

    function cancelDateEdit() {
        setDateInput(reportDate);
        setDateEditing(false);
        setMessage("");
    }

    // ====================================================
    // ADD / EDIT / DELETE JOBS
    // ====================================================

    function openAdd() {
        setEditId(null);
        setForm({ ...blank });
        setShowEditor(true);
        setMessage("");
    }

    function openEdit(job: Job) {
        const next = {} as JobFields;

        for (const column of columns) {
            next[column.key] = job[column.key] || "";
        }

        setForm(next);
        setEditId(job.id);
        setShowEditor(true);
        setMessage("");
    }

    function updateField(field: FieldName, value: string) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    async function saveJob() {
        if (!canEdit || busy) return;

        if (!form.job_description.trim()) {
            setMessage("Job description is required.");
            return;
        }

        setBusy(true);

        try {
            if (editId === null) {
                await api("POST", {
                    action: "add",
                    report_date: reportDate,
                    job: form,
                });
                setMessage("New job added.");
            } else {
                await api("PATCH", {
                    id: editId,
                    job: form,
                });
                setMessage("Job updated.");
            }

            setShowEditor(false);
            setEditId(null);
            await loadJobs();
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to save job."
            );
        } finally {
            setBusy(false);
        }
    }

    async function deleteJob(id: number) {
        if (!canEdit || busy) return;

        if (!window.confirm("Delete this job permanently?")) {
            return;
        }

        setBusy(true);

        try {
            await api("DELETE", { id });
            setMessage("Job deleted.");
            await loadJobs();
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to delete job."
            );
        } finally {
            setBusy(false);
        }
    }

    // ====================================================
    // EXCEL IMPORT
    // ====================================================

    async function importExcel(
        event: ChangeEvent<HTMLInputElement>
    ) {
        const file = event.target.files?.[0];

        if (!file || !canEdit || busy) return;

        setBusy(true);

        try {
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, {
                type: "array",
            });

            const sheet = workbook.Sheets["Update"];

            if (!sheet) {
                throw new Error("Worksheet 'Update' not found.");
            }

            if (
                excelCell(sheet, 2, 3).trim() !==
                "Description of Jobs"
            ) {
                throw new Error("Excel template does not match.");
            }

            const rows: Array<
                JobFields & {
                    source_row: number;
                    report_date: string;
                }
            > = [];

            for (let row = 4; row <= 21; row++) {
                const item: JobFields = {
                    dept_issue: excelCell(sheet, row, 0),
                    sub_section: excelCell(sheet, row, 1),
                    priority: excelCell(sheet, row, 2),
                    job_description: excelCell(sheet, row, 3),
                    responsible_persons: excelCell(sheet, row, 4),
                    action_time: excelCell(sheet, row, 5),
                    weekly_progress: excelCell(sheet, row, 6),
                    cumulative_progress: excelCell(sheet, row, 7),
                    recovery_plan: excelCell(sheet, row, 8),
                };

                rows.push({
                    ...item,
                    source_row: row + 1,
                    report_date: reportDate,
                });
            }

            if (
                rows.length !== 18 ||
                rows.some((row) => !row.job_description.trim())
            ) {
                throw new Error("Expected 18 valid Excel jobs.");
            }

            if (
                !window.confirm(
                    "Import 18 jobs? Existing records will be preserved."
                )
            ) {
                return;
            }

            const result = await api("POST", {
                action: "import",
                jobs: rows,
            });

            setMessage(result.message || "Excel import completed.");
            await loadJobs();
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Excel import failed."
            );
        } finally {
            setBusy(false);
            event.target.value = "";
        }
    }

    // ====================================================
    // EXCEL EXPORT
    // ====================================================

    function exportExcel() {
        const rows: (string | number)[][] = [
            [
                "AUKO TEX GROUP",
                "",
                "",
                "Dept: IT",
                "Pending Job List with Progress Status",
                "",
                "",
                "",
                reportDate,
            ],
            [],
            columns.map((column) => column.label),
            [
                "",
                "",
                "",
                "",
                "a) Concern\nb) Supervising",
                "a) Start\nb) Finish\nc) Total Days",
                "a) Target\nb) Achieve\nc) Tgt. Behind",
                "a) Target\nb) Achieve\nc) Tgt. Behind",
                "",
            ],
        ];

        for (const { job } of grouped) {
            rows.push(
                columns.map(
                    (column) => displayCell(job, column.key)
                )
            );
        }

        rows.push([]);
        rows.push(["", "", "", "Notes:"]);

        for (const note of notes) {
            rows.push(["", "", "", note]);
        }

        const sheet = XLSX.utils.aoa_to_sheet(rows);

        sheet["!cols"] = [
            { wch: 18 },
            { wch: 22 },
            { wch: 11 },
            { wch: 62 },
            { wch: 30 },
            { wch: 26 },
            { wch: 26 },
            { wch: 26 },
            { wch: 45 },
        ];

        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(
            workbook,
            sheet,
            "Update"
        );

        XLSX.writeFile(
            workbook,
            "AUKO_TEX_IT_Pending_List.xlsx"
        );
    }

    // ====================================================
    // PDF EXPORT
    // ====================================================

    function exportPDF() {
        const doc = new jsPDF({
            orientation: "portrait",
            unit: "pt",
            format: "a4",
            compress: true,
        });

        const pageHeight = doc.internal.pageSize.getHeight();

        const LEFT = 24;
        const WIDTHS = [
            27, 52, 23, 144, 77, 61, 54, 54, 55,
        ];

        const X: number[] = [LEFT];

        WIDTHS.forEach((width) => {
            X.push(X[X.length - 1] + width);
        });

        const tableWidth = X[9] - LEFT;

        const TITLE_Y = 20;
        const TITLE_H = 23;
        const HEADER_Y = TITLE_Y + TITLE_H;
        const HEADER_H = 67;
        const BODY_Y = HEADER_Y + HEADER_H;

        const FONT = 5.8;
        const LINE_H = 7.1;
        const FOOTER_H = 62;

        const MAX_BODY_Y =
            pageHeight - 19 - FOOTER_H - 8;

        function setFill(color: RGB) {
            doc.setFillColor(color[0], color[1], color[2]);
        }

        function setText(color: RGB) {
            doc.setTextColor(color[0], color[1], color[2]);
        }

        function box(
            x: number,
            y: number,
            width: number,
            height: number,
            fill?: RGB
        ) {
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.45);

            if (fill) {
                setFill(fill);
                doc.rect(x, y, width, height, "FD");
            } else {
                doc.rect(x, y, width, height, "S");
            }
        }

        function write(
            value: string,
            x: number,
            y: number,
            size = FONT,
            bold = false,
            options?: {
                align?: "left" | "center" | "right";
                color?: RGB;
            }
        ) {
            doc.setFont(
                "helvetica",
                bold ? "bold" : "normal"
            );
            doc.setFontSize(size);
            setText(options?.color || BLACK);

            doc.text(String(value), x, y, {
                align: options?.align || "left",
            });
        }

        function wrap(
            value: string,
            width: number,
            size = FONT,
            bold = false
        ): string[] {
            doc.setFont(
                "helvetica",
                bold ? "bold" : "normal"
            );
            doc.setFontSize(size);

            const result: string[] = [];

            String(value || "")
                .replace(/\r/g, "")
                .split("\n")
                .forEach((line) => {
                    if (!line) {
                        result.push("");
                    } else {
                        result.push(
                            ...(doc.splitTextToSize(
                                line,
                                Math.max(8, width)
                            ) as string[])
                        );
                    }
                });

            return result.length ? result : [""];
        }

        function centerText(
            value: string,
            x: number,
            y: number,
            width: number,
            height: number,
            size = FONT,
            bold = false,
            color: RGB = BLACK
        ) {
            const lines = wrap(value, width - 4, size, bold);
            const lh = size * 1.22;

            const firstY =
                y + (height - lines.length * lh) / 2 + size;

            lines.forEach((line, index) => {
                write(
                    line,
                    x + width / 2,
                    firstY + index * lh,
                    size,
                    bold,
                    {
                        align: "center",
                        color,
                    }
                );
            });
        }

        // ----------------------------------------
        // VERTICAL TEXT - INSIDE PDF CELL
        // ----------------------------------------

        function drawVerticalText(
            label: string,
            cellX: number,
            cellY: number,
            cellWidth: number,
            cellHeight: number,
            fontSize = 6.2,
            bold = true,
            color: RGB = BLACK
        ) {
            if (
                !label.trim() ||
                cellWidth <= 0 ||
                cellHeight <= 0
            ) {
                return;
            }

            const scale = 4;
            const canvas = document.createElement("canvas");

            canvas.width = Math.ceil(cellWidth * scale);
            canvas.height = Math.ceil(cellHeight * scale);

            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            ctx.scale(scale, scale);

            let size = fontSize;
            ctx.font =
                `${bold ? "bold" : "normal"} ${size}px Arial`;

            while (
                size > 3.5 &&
                ctx.measureText(label).width > cellHeight - 6
            ) {
                size -= 0.2;
                ctx.font =
                    `${bold ? "bold" : "normal"} ${size}px Arial`;
            }

            ctx.fillStyle =
                `rgb(${color[0]},${color[1]},${color[2]})`;

            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            ctx.translate(
                cellWidth / 2,
                cellHeight / 2
            );

            ctx.rotate(-Math.PI / 2);
            ctx.fillText(label, 0, 0, cellHeight - 6);

            doc.addImage(
                canvas.toDataURL("image/png"),
                "PNG",
                cellX,
                cellY,
                cellWidth,
                cellHeight
            );
        }

        // ----------------------------------------
        // TITLE
        // ----------------------------------------

        function drawTitle(continued: boolean) {
            const widths = [
                110,
                125,
                255,
                tableWidth - 490,
            ];

            const labels = [
                "AUKO TEX GROUP",
                "Dept: IT",
                continued
                    ? "Pending Job List with Progress Status (Continued)"
                    : "Pending Job List with Progress Status",
                reportDate,
            ];

            let x = LEFT;

            labels.forEach((label, index) => {
                box(x, TITLE_Y, widths[index], TITLE_H);

                centerText(
                    label,
                    x,
                    TITLE_Y,
                    widths[index],
                    TITLE_H,
                    index === 2 ? 7 : 7.3,
                    true
                );

                x += widths[index];
            });
        }

        // ----------------------------------------
        // HEADER
        // ----------------------------------------

        function drawHeader() {
            for (let col = 0; col < 9; col++) {
                box(X[col], HEADER_Y, WIDTHS[col], HEADER_H, GREY);
            }

            const vertical: {
                label: string;
                col: number;
                color: RGB;
            }[] = [
                    { label: "Dept / Issue", col: 0, color: BLUE },
                    { label: "SUB Section", col: 1, color: BLUE },
                    { label: "Priority", col: 2, color: RED },
                ];

            vertical.forEach(({ label, col, color }) => {
                drawVerticalText(
                    label,
                    X[col],
                    HEADER_Y,
                    WIDTHS[col],
                    HEADER_H,
                    6.2,
                    true,
                    color
                );
            });

            centerText(
                "Description of Jobs",
                X[3],
                HEADER_Y,
                WIDTHS[3],
                HEADER_H,
                6.1
            );

            const headings = [
                "Responsible Persons",
                "Action Time",
                "Weekly Progress\nStatus %",
                "Cumulative Progress\nStatus %",
            ];

            const subheadings = [
                "a) Concern\nb) Supervising",
                "a) Start\nb) Finish\nc) Total Days",
                "a) Target\nb) Achieve\nc) Tgt. Behind",
                "a) Target\nb) Achieve\nc) Tgt. Behind",
            ];

            for (let i = 0; i < 4; i++) {
                const col = i + 4;

                centerText(
                    headings[i],
                    X[col],
                    HEADER_Y,
                    WIDTHS[col],
                    27,
                    5.7,
                    true
                );

                doc.line(
                    X[col],
                    HEADER_Y + 27,
                    X[col + 1],
                    HEADER_Y + 27
                );

                subheadings[i]
                    .split("\n")
                    .forEach((line, index) => {
                        write(
                            line,
                            X[col] + 2,
                            HEADER_Y + 38 + index * 8,
                            5.4
                        );
                    });
            }

            centerText(
                "Reasons for Target Behind With Recovery Action Plan",
                X[8],
                HEADER_Y,
                WIDTHS[8],
                HEADER_H,
                5.2,
                false,
                RED
            );
        }

        // ----------------------------------------
        // PREPARE ROWS
        // ----------------------------------------

        const printRows = grouped.map(({ job }) => {
            const values = [
                job.dept_issue,
                job.sub_section,
                job.priority,
                job.job_description,
                job.responsible_persons,
                actionTimeDisplay(job.action_time),
                job.weekly_progress,
                job.cumulative_progress,
                job.recovery_plan,
            ];

            const lines = values.map((value, col) =>
                wrap(value, WIDTHS[col] - 5)
            );

            const maxLines = Math.max(
                3,
                ...lines.slice(2).map((part) => part.length)
            );

            return {
                job,
                lines,
                height: Math.max(
                    24,
                    maxLines * LINE_H + 5
                ),
            };
        });

        // ----------------------------------------
        // BODY ROW
        // ----------------------------------------

        function drawRow(
            row: (typeof printRows)[number],
            y: number
        ) {
            const priority = row.job.priority.trim();

            const fill: RGB | undefined =
                priority === "1"
                    ? RED
                    : priority === "2"
                        ? YELLOW
                        : priority === "3"
                            ? GREEN
                            : undefined;

            for (let col = 2; col < 9; col++) {
                box(
                    X[col],
                    y,
                    WIDTHS[col],
                    row.height,
                    col === 2 ? fill : undefined
                );

                const content = row.lines[col];
                const lh = FONT * 1.22;
                const textHeight = content.length * lh;

                let ty =
                    y +
                    Math.max(
                        2.5 + lh * 0.8,
                        (row.height - textHeight) / 2 + lh * 0.8
                    );

                content.forEach((line) => {
                    write(
                        line,
                        col === 2
                            ? X[col] + WIDTHS[col] / 2
                            : X[col] + 2.2,
                        ty,
                        FONT,
                        col === 2,
                        {
                            align: col === 2 ? "center" : "left",
                            color:
                                col === 2 &&
                                    (priority === "1" || priority === "3")
                                    ? WHITE
                                    : BLACK,
                        }
                    );

                    ty += lh;
                });
            }
        }

        // ----------------------------------------
        // MERGED DEPARTMENT / SECTION CELLS
        // ----------------------------------------

        function drawGroups(
            first: number,
            last: number,
            positions: number[],
            bottomY: number
        ) {
            // Department
            let index = first;

            while (index < last) {
                const key = normalize(
                    printRows[index].job.dept_issue
                );

                const label =
                    printRows[index].job.dept_issue.trim();

                let end = index + 1;

                while (
                    end < last &&
                    normalize(printRows[end].job.dept_issue) === key
                ) {
                    end++;
                }

                const top = positions[index - first];
                const bottom =
                    end < last
                        ? positions[end - first]
                        : bottomY;

                box(X[0], top, WIDTHS[0], bottom - top);

                drawVerticalText(
                    label,
                    X[0],
                    top,
                    WIDTHS[0],
                    bottom - top,
                    6.2,
                    true,
                    BLACK
                );

                index = end;
            }

            // Subsection
            index = first;

            while (index < last) {
                const dept = normalize(
                    printRows[index].job.dept_issue
                );
                const section = normalize(
                    printRows[index].job.sub_section
                );
                const label =
                    printRows[index].job.sub_section.trim();

                let end = index + 1;

                while (
                    end < last &&
                    normalize(printRows[end].job.dept_issue) === dept &&
                    normalize(printRows[end].job.sub_section) === section
                ) {
                    end++;
                }

                const top = positions[index - first];
                const bottom =
                    end < last
                        ? positions[end - first]
                        : bottomY;

                box(X[1], top, WIDTHS[1], bottom - top);

                centerText(
                    label,
                    X[1],
                    top,
                    WIDTHS[1],
                    bottom - top,
                    5.7
                );

                index = end;
            }
        }

        // ----------------------------------------
        // FOOTER
        // ----------------------------------------

        function drawFooter(y: number) {
            box(LEFT, y, tableWidth, FOOTER_H);

            const notesX = X[3] + 2;

            write("Notes:", notesX, y + 11, 6.3, true);

            notes.forEach((note, index) => {
                const lines = wrap(
                    note,
                    X[7] - notesX - 8,
                    5.3
                );

                lines.forEach((line, lineIndex) => {
                    write(
                        line,
                        notesX,
                        y + 20 + index * 9.5 + lineIndex * 6,
                        5.3
                    );
                });
            });

            const legendX = X[7] + 2;

            write("Legend:", legendX, y + 11, 6.2, true);

            const legend: {
                label: string;
                color: RGB;
            }[] = [
                    { label: "First Priority", color: RED },
                    { label: "Second Priority", color: YELLOW },
                    { label: "Third Priority", color: GREEN },
                ];

            legend.forEach((item, index) => {
                const ly = y + 17 + index * 12;

                setFill(item.color);
                doc.rect(legendX, ly, 28, 10, "F");

                write(
                    item.label,
                    legendX + 30,
                    ly + 7,
                    5.1
                );
            });
        }

        // ----------------------------------------
        // PAGES
        // ----------------------------------------

        let current = 0;
        let pageNumber = 0;

        while (current < printRows.length) {
            if (pageNumber > 0) doc.addPage();

            drawTitle(pageNumber > 0);
            drawHeader();

            const first = current;
            const positions: number[] = [];

            let y = BODY_Y;

            while (current < printRows.length) {
                const row = printRows[current];

                if (
                    y + row.height > MAX_BODY_Y &&
                    current > first
                ) {
                    break;
                }

                positions.push(y);
                drawRow(row, y);

                y += row.height;
                current++;
            }

            drawGroups(first, current, positions, y);

            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.9);

            doc.rect(
                LEFT,
                TITLE_Y,
                tableWidth,
                y - TITLE_Y,
                "S"
            );

            if (current >= printRows.length) {
                if (y + FOOTER_H <= pageHeight - 19) {
                    drawFooter(y);
                } else {
                    doc.addPage();
                    drawTitle(true);
                    drawFooter(BODY_Y);
                }
            }

            pageNumber++;
        }

        if (printRows.length === 0) {
            drawTitle(false);
            drawHeader();
            drawFooter(BODY_Y);
        }

        doc.save("AUKO_TEX_IT_Pending_List.pdf");
    }

    // ====================================================
    // PAGE UI
    // ====================================================

    return (
        <main className="min-h-screen bg-[#f4f4f4] p-3 text-[#111111] md:p-5">
            <div className="mx-auto w-full max-w-[1920px]">
                {/* PAGE HEADER */}

                <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <Link
                            href="/"
                            className="text-sm font-semibold text-[#b58c16]"
                        >
                            ← Central Portal
                        </Link>

                        <h1 className="mt-3 text-2xl font-bold md:text-3xl">
                            IT Pending Job List
                        </h1>

                        <div className="mt-2 h-[3px] w-24 bg-[#d4af37]" />

                        {/* EDITABLE REPORT DATE */}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-sm text-gray-600">
                                AUKO TEX GROUP | Dept: IT | Report Date:
                            </span>

                            {canEdit && dateEditing ? (
                                <>
                                    <input
                                        type="text"
                                        value={dateInput}
                                        onChange={(event) =>
                                            setDateInput(event.target.value)
                                        }
                                        placeholder="DD.MM.YYYY"
                                        maxLength={10}
                                        aria-label="Report Date"
                                        className="w-[132px] rounded border border-[#d4af37] bg-white px-3 py-2 text-sm font-semibold text-[#111111] outline-none"
                                    />

                                    <button
                                        type="button"
                                        onClick={saveReportDate}
                                        disabled={busy}
                                        className="rounded bg-[#111111] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                                    >
                                        {busy ? "Saving..." : "Save Date"}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={cancelDateEdit}
                                        disabled={busy}
                                        className="rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800"
                                    >
                                        Cancel
                                    </button>
                                </>
                            ) : (
                                <>
                                    <span className="text-sm font-bold text-gray-900">
                                        {reportDate}
                                    </span>

                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDateInput(reportDate);
                                                setDateEditing(true);
                                            }}
                                            className="rounded border border-[#d4af37] bg-white px-3 py-1 text-xs font-semibold text-[#111111] hover:bg-amber-50"
                                        >
                                            Edit Date
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* EXPORT / ADD BUTTONS */}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={exportExcel}
                            disabled={!filtered.length}
                            className="rounded bg-green-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                        >
                            Export Excel
                        </button>

                        <button
                            type="button"
                            onClick={exportPDF}
                            disabled={!filtered.length}
                            className="rounded bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                        >
                            Export PDF
                        </button>

                        {canEdit && (
                            <>
                                <label className="cursor-pointer rounded bg-[#d4af37] px-4 py-2 text-sm font-bold text-black">
                                    Import Excel
                                    <input
                                        type="file"
                                        accept=".xlsx,.xls"
                                        disabled={busy}
                                        onChange={importExcel}
                                        className="hidden"
                                    />
                                </label>

                                <button
                                    type="button"
                                    onClick={openAdd}
                                    disabled={busy}
                                    className="rounded bg-[#111111] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                                >
                                    + Add Job
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* MESSAGE */}

                {message && (
                    <div
                        role="status"
                        className="mb-4 rounded border bg-white p-3 text-sm font-semibold text-gray-900"
                    >
                        {message}
                    </div>
                )}

                {/* KPI */}

                <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
                    {[
                        ["Total Jobs", jobs.length, "text-gray-900"],
                        ["First Priority", countPriority("1"), "text-red-600"],
                        ["Second Priority", countPriority("2"), "text-yellow-700"],
                        ["Third Priority", countPriority("3"), "text-green-700"],
                        ["Displayed Jobs", filtered.length, "text-gray-900"],
                    ].map(([label, value, color]) => (
                        <div
                            key={String(label)}
                            className="rounded border border-gray-200 bg-white p-3"
                        >
                            <p className="text-xs font-semibold text-gray-600">
                                {label}
                            </p>
                            <p className={`mt-1 text-2xl font-bold ${color}`}>
                                {value}
                            </p>
                        </div>
                    ))}
                </div>

                {/* SEARCH */}

                <div className="mb-4 flex flex-wrap gap-3 rounded border bg-white p-3">
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search jobs, departments, persons..."
                        className={`${inputClass} min-w-[220px] flex-1`}
                    />

                    <select
                        value={priorityFilter}
                        onChange={(event) =>
                            setPriorityFilter(event.target.value)
                        }
                        className={`${inputClass} max-w-[200px]`}
                    >
                        <option value="">All Priorities</option>
                        <option value="1">First Priority</option>
                        <option value="2">Second Priority</option>
                        <option value="3">Third Priority</option>
                    </select>

                    <button
                        type="button"
                        onClick={() => {
                            setSearch("");
                            setPriorityFilter("");
                        }}
                        className="rounded border px-4 py-2 text-sm font-semibold text-gray-900"
                    >
                        Clear
                    </button>
                </div>

                {/* GROUPED JOB TABLE */}

                <section className="overflow-x-auto rounded border border-gray-300 bg-white">
                    <table className="w-full table-fixed border-collapse text-[11px] leading-[1.4] text-[#111111] xl:text-xs">
                        <colgroup>
                            <col style={{ width: "3%" }} />
                            <col style={{ width: "7%" }} />
                            <col style={{ width: "8%" }} />
                            <col style={{ width: "4%" }} />
                            <col style={{ width: "21%" }} />
                            <col style={{ width: "12%" }} />
                            <col style={{ width: "10%" }} />
                            <col style={{ width: "9%" }} />
                            <col style={{ width: "9%" }} />
                            <col style={{ width: "11%" }} />
                            {canEdit && <col style={{ width: "6%" }} />}
                        </colgroup>

                        <thead className="bg-[#111111] text-white">
                            <tr>
                                <th className="border-r border-gray-600 p-2">
                                    SL
                                </th>
                                <th className="border-r border-gray-600 p-2">
                                    Dept / Issue
                                </th>
                                <th className="border-r border-gray-600 p-2">
                                    SUB Section
                                </th>
                                <th className="border-r border-gray-600 p-2">
                                    Priority
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Description of Jobs
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Responsible Persons
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Action Time
                                    <span className="mt-1 block whitespace-pre-line text-[10px] font-normal">
                                        {"a) Start\nb) Finish\nc) Total Days"}
                                    </span>
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Weekly Progress %
                                    <span className="mt-1 block whitespace-pre-line text-[10px] font-normal">
                                        {"a) Target\nb) Achieve\nc) Behind"}
                                    </span>
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Cumulative Progress %
                                    <span className="mt-1 block whitespace-pre-line text-[10px] font-normal">
                                        {"a) Target\nb) Achieve\nc) Behind"}
                                    </span>
                                </th>
                                <th className="border-r border-gray-600 p-2 text-left">
                                    Recovery Action Plan
                                </th>
                                {canEdit && (
                                    <th className="p-2 text-center">
                                        Action
                                    </th>
                                )}
                            </tr>
                        </thead>

                        <tbody className="bg-white text-[#111111]">
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan={canEdit ? 11 : 10}
                                        className="p-10 text-center"
                                    >
                                        Loading jobs...
                                    </td>
                                </tr>
                            ) : grouped.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={canEdit ? 11 : 10}
                                        className="p-10 text-center"
                                    >
                                        No pending jobs found.
                                    </td>
                                </tr>
                            ) : (
                                grouped.map(
                                    ({ job, deptSpan, sectionSpan }, index) => (
                                        <tr
                                            key={job.id}
                                            className="border-b border-gray-300 hover:bg-amber-50"
                                        >
                                            <td className="border-r p-2 text-center align-middle font-semibold">
                                                {index + 1}
                                            </td>

                                            {deptSpan > 0 && (
                                                <td
                                                    rowSpan={deptSpan}
                                                    className="border-r border-b border-gray-400 bg-gray-50 px-1 py-2 text-center align-middle font-bold text-gray-900"
                                                >
                                                    <span className="block break-words">
                                                        {job.dept_issue}
                                                    </span>
                                                </td>
                                            )}

                                            {sectionSpan > 0 && (
                                                <td
                                                    rowSpan={sectionSpan}
                                                    className="border-r border-b border-gray-300 px-1 py-2 text-center align-middle font-medium"
                                                >
                                                    <span className="block break-words">
                                                        {job.sub_section}
                                                    </span>
                                                </td>
                                            )}

                                            <td
                                                className={`border-r p-2 text-center align-middle font-bold ${priorityClass(
                                                    job.priority
                                                )}`}
                                            >
                                                {job.priority || "-"}
                                            </td>

                                            <td className="whitespace-pre-line break-words border-r p-2 align-middle [overflow-wrap:anywhere]">
                                                {job.job_description || "-"}
                                            </td>

                                            <td className="whitespace-pre-line break-words border-r p-2 align-middle [overflow-wrap:anywhere]">
                                                {job.responsible_persons || "-"}
                                            </td>

                                            <td className="whitespace-pre-line break-words border-r p-2 align-middle">
                                                {actionTimeDisplay(job.action_time) || "-"}
                                            </td>

                                            <td className="whitespace-pre-line border-r p-2 align-middle">
                                                {job.weekly_progress || "-"}
                                            </td>

                                            <td className="whitespace-pre-line border-r p-2 align-middle">
                                                {job.cumulative_progress || "-"}
                                            </td>

                                            <td className="whitespace-pre-line break-words border-r p-2 align-middle [overflow-wrap:anywhere]">
                                                {job.recovery_plan || "-"}
                                            </td>

                                            {canEdit && (
                                                <td className="p-2 text-center align-middle">
                                                    <div className="flex flex-col gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEdit(job)}
                                                            className="font-semibold text-blue-700"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={() => deleteJob(job.id)}
                                                            className="font-semibold text-red-700"
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    )
                                )
                            )}
                        </tbody>
                    </table>
                </section>

                {/* NOTES */}

                <div className="mt-4 grid gap-4 rounded border bg-white p-4 md:grid-cols-[1fr_auto]">
                    <div>
                        <p className="text-sm font-bold">Notes</p>

                        <div className="mt-2 space-y-1 text-xs text-gray-700">
                            {notes.map((note) => (
                                <p key={note}>{note}</p>
                            ))}
                        </div>
                    </div>

                    <div className="min-w-[180px]">
                        <p className="text-sm font-bold">
                            Priority Legend
                        </p>

                        {[
                            ["1", "First Priority"],
                            ["2", "Second Priority"],
                            ["3", "Third Priority"],
                        ].map(([priority, label]) => (
                            <div
                                key={priority}
                                className="mt-1 flex items-center gap-2"
                            >
                                <span
                                    className={`w-12 p-1 text-center text-xs font-bold ${priorityClass(
                                        priority
                                    )}`}
                                >
                                    {priority}
                                </span>
                                <span className="text-xs">{label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ADD / EDIT MODAL */}

            {showEditor && canEdit && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="job-editor-title"
                        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-6 text-[#111111]"
                    >
                        <h2
                            id="job-editor-title"
                            className="text-xl font-bold"
                        >
                            {editId === null
                                ? "Add Pending Job"
                                : "Update Pending Job"}
                        </h2>

                        <div className="mt-5 grid gap-4 md:grid-cols-2">
                            {columns.map((column) => (
                                <div
                                    key={column.key}
                                    className={
                                        column.key === "job_description" ||
                                            column.key === "recovery_plan"
                                            ? "md:col-span-2"
                                            : ""
                                    }
                                >
                                    <label className="mb-2 block text-sm font-semibold">
                                        {column.label}
                                    </label>

                                    {column.key === "priority" ? (
                                        <select
                                            value={form.priority}
                                            onChange={(event) =>
                                                updateField(
                                                    "priority",
                                                    event.target.value
                                                )
                                            }
                                            className={inputClass}
                                        >
                                            <option value="">Select Priority</option>
                                            <option value="1">1 - First</option>
                                            <option value="2">2 - Second</option>
                                            <option value="3">3 - Third</option>
                                        </select>
                                    ) : (
                                        <textarea
                                            rows={
                                                column.key === "job_description" ||
                                                    column.key === "recovery_plan"
                                                    ? 4
                                                    : 3
                                            }
                                            maxLength={10000}
                                            value={form[column.key]}
                                            onChange={(event) =>
                                                updateField(
                                                    column.key,
                                                    event.target.value
                                                )
                                            }
                                            className={inputClass}
                                        />
                                    )}

                                    {column.key === "action_time" && (
                                        <p className="mt-2 whitespace-pre-line rounded bg-gray-100 p-2 text-xs">
                                            {actionTimeDisplay(form.action_time) ||
                                                "Enter Start and Finish dates."}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => setShowEditor(false)}
                                className="rounded border px-5 py-3 font-semibold"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                disabled={busy}
                                onClick={saveJob}
                                className="rounded bg-[#111111] px-5 py-3 font-semibold text-white disabled:opacity-50"
                            >
                                {busy ? "Saving..." : "Save Job"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
