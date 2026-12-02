import Link from "next/link";
export default function EntityLabel({
  name,
  domain,
  href,
}: {
  name: string;
  domain: string;
  href: string;
}) {
  return (
    <div className="entity-label">
      <span className="entity-mark" aria-hidden="true">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <div>
        <Link href={href}>{name}</Link>
        <small>{domain}</small>
      </div>
    </div>
  );
}
