import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <p className="text-4xl" aria-hidden>
        🌫️
      </p>
      <h1 className="heading mt-2 text-xl">找不到這門課程</h1>
      <p className="mt-1 text-sm text-ink-soft">課程可能已封存、你已被移出，或網址不正確。</p>
      <Link href="/courses" className="btn-primary mt-4">
        回到我的課程
      </Link>
    </div>
  );
}
