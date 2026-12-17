import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-start gap-5 px-6">
      <h1 className="loose text-[40px]">There&apos;s no page here.</h1>
      <Link href="/library" className="btn btn-main shape shape-sm">Go to your library</Link>
    </main>
  );
}
