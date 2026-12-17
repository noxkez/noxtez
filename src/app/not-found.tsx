import Link from "next/link";

export default function NotFound() {
  return <><header className="page-heading"><h1>Page unavailable</h1><p>This page may have moved or the feature may be disabled.</p></header><Link href="/tools" className="button button-primary">Browse available tools </Link></>;
}

