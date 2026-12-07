import React from "react";
import { Icon } from "./Icons.jsx";

/**
 * Barra reutilizable de búsqueda en tiempo real y filtro por estados reales del backend.
 */
export function FilterBar({
  searchId,
  searchLabel = "Buscar",
  placeholder = "Buscar por código, productor o parcela…",
  query,
  onQueryChange,
  statusId,
  statusLabel = "Estado",
  allLabel = "Todos los estados",
  statusValue,
  onStatusChange,
  statusOptions = [],
  totalCount,
  filteredCount,
  itemLabel = "registros",
}) {
  const hasFilters = Boolean(query.trim()) || Boolean(statusValue);
  return (
    <div className="filter-bar" role="search" aria-label={searchLabel}>
      <div className="filter-bar-row">
        <div className="search-input-wrap">
          <label htmlFor={searchId} className="sr-only">
            {searchLabel}
          </label>
          <span className="search-icon">
            <Icon name="search" size={16} />
          </span>
          <input
            id={searchId}
            type="search"
            className="search-input"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={placeholder}
          />
        </div>
        {statusOptions.length > 0 && (
          <div className="filter-select-wrap">
            <label htmlFor={statusId} className="sr-only">
              {statusLabel}
            </label>
            <select
              id={statusId}
              className="filter-select"
              value={statusValue}
              onChange={(e) => onStatusChange(e.target.value)}
            >
              <option value="">{allLabel}</option>
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {statusOptions.length > 0 && statusOptions.length <= 12 && (
        <div
          className="status-pills"
          role="group"
          aria-label={`Filtrar por ${statusLabel.toLowerCase()}`}
        >
          <button
            type="button"
            className={`status-pill${statusValue === "" ? " active" : ""}`}
            aria-pressed={statusValue === ""}
            onClick={() => onStatusChange("")}
          >
            Todos
            {typeof totalCount === "number" && (
              <span className="pill-count">{totalCount}</span>
            )}
          </button>
          {statusOptions.map((opt) => (
            <button
              type="button"
              key={opt.value}
              className={`status-pill${statusValue === opt.value ? " active" : ""}${opt.tone ? " tone-" + opt.tone : ""}`}
              aria-pressed={statusValue === opt.value}
              onClick={() =>
                onStatusChange(statusValue === opt.value ? "" : opt.value)
              }
            >
              {opt.label}
              {typeof opt.count === "number" && (
                <span className="pill-count">{opt.count}</span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="filter-summary">
        <span>
          Mostrando <strong>{filteredCount}</strong> de{" "}
          <strong>{totalCount}</strong> {itemLabel}
        </span>
        {hasFilters && (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              onQueryChange("");
              if (onStatusChange) onStatusChange("");
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
    </div>
  );
}
