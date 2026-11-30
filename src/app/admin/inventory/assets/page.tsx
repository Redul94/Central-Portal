
import Link from "next/link";

export default function AdminInventoryPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#f4f4f4] p-6">
      <div className="w-full max-w-xl rounded-xl border border-gray-200 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-3xl">
          📦
        </div>

        <h1 className="mt-6 text-3xl font-bold text-[#111111]">
          IT Inventory
        </h1>

        <div className="mx-auto mt-3 h-1 w-20 bg-[#d4af37]" />

        <h2 className="mt-6 text-2xl font-semibold text-[#d4af37]">
          Upcoming
        </h2>

        <p className="mt-3 text-sm text-gray-600">
          This module is under development.
        </p>

        <Link
          href="/admin"
          className="mt-8 inline-block rounded bg-[#111111] px-6 py-3 text-sm font-semibold text-white hover:bg-gray-800"
        >
          Back to Admin
        </Link>
      </div>
    </main>
  );
}
