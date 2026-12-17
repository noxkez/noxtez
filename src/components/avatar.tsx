export function Avatar({ id,name,theme }: { id?:string;name:string;theme:string }) {
  if (theme.startsWith("data:image/jpeg;base64,") || (theme === "photo" && id)) return <img className="avatar" alt="" width="34" height="34" src={theme === "photo" ? "/api/community/avatar?id="+id : theme}/>;
  const initials = name.trim().split(/\s+/u).slice(0,2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return <span className={"avatar tone-"+theme} aria-hidden="true">{initials || "?"}</span>;
}

