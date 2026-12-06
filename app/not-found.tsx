import Link from "next/link";

export default function NotFound() {
  return (
    <div className="loginwrap">
      <div className="loginbox">
        <h1>Page not found</h1>
        <p className="muted"><Link href="/">Go to the dashboard</Link></p>
      </div>
    </div>
  );
}
