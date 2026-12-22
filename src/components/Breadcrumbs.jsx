import { Fragment } from "react";
import { Link } from "react-router-dom";

export default function Breadcrumbs({ trail }) {
  return (
    <nav className="breadcrumbs" aria-label="Хлебные крошки">
      <Link to="/">Главная</Link>
      {trail.map(({ label, to }) => (
        <Fragment key={label}>
          <span>/</span>
          {to ? (
            <Link to={to}>{label}</Link>
          ) : (
            <span aria-current="page">{label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
