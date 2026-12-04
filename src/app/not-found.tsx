import Link from "next/link";
export default function NotFound() {
  return (<main className="grid min-h-screen place-items-center px-4 text-center"><div><h1 className="text-2xl font-semibold">Page not found</h1><p className="mt-2 text-muted">That page doesn&apos;t exist or you don&apos;t have access to it.</p><Link href="/" className="mt-4 inline-block underline">Go home</Link></div></main>);
}
