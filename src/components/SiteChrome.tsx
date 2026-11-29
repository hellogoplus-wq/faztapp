import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-head">
      <div className="wrap">
        <Link href="/" className="brand">
          <img src="/logo.webp" alt="" />
          FAZT
        </Link>
        <nav className="row">
          <a href="https://instagram.com/fazt.photo" target="_blank" rel="noreferrer">
            @fazt.photo
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap row spread">
        <span>© {new Date().getFullYear()} Fazt Photo · Fazt jadinya, abadi kenangannya.</span>
        <span>Fast result, forever memories.</span>
      </div>
    </footer>
  );
}
