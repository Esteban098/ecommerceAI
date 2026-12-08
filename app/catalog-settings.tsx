"use client";
import { useState } from "react";
import { categoryLabel } from "@/lib/catalog";

type Props = {
  categories: string[];
  styles: Array<{ id: string; name: string }>;
  busy: boolean;
  onAddCategory: (name: string) => Promise<string | null>;
  onRenameCategory: (oldName: string, name: string) => Promise<void>;
  onRenameStyle: (id: string, name: string) => Promise<void>;
};
export default function CatalogSettings({
  categories,
  styles,
  busy,
  onAddCategory,
  onRenameCategory,
  onRenameStyle,
}: Props) {
  const [newName, setNewName] = useState("");
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>(
    {},
  );
  const [styleDrafts, setStyleDrafts] = useState<Record<string, string>>({});
  return (
    <div className="catalog-settings">
      <section className="panel profile">
        <h2>Categorías del catálogo</h2>
        <p className="muted">
          Agregá o renombrá categorías para organizar tus productos. También
          podés dejarlos sin categoría.
        </p>
        <form
          className="settings-row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onAddCategory(newName)) setNewName("");
          }}
        >
          <label>
            Nueva categoría
            <input
              value={newName}
              maxLength={80}
              required
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. Accesorios"
            />
          </label>
          <button className="secondary" disabled={busy || !newName.trim()}>
            Agregar
          </button>
        </form>
        {categories.map((name) => (
          <form
            className="settings-row"
            key={name}
            onSubmit={(e) => {
              e.preventDefault();
              void onRenameCategory(name, categoryDrafts[name] ?? name);
            }}
          >
            <label>
              Nombre de categoría
              <input
                aria-label={`Renombrar categoría ${categoryLabel(name)}`}
                maxLength={80}
                required
                value={categoryDrafts[name] ?? name}
                onChange={(e) =>
                  setCategoryDrafts((current) => ({
                    ...current,
                    [name]: e.target.value,
                  }))
                }
              />
            </label>
            <button
              className="secondary"
              disabled={
                busy ||
                !categoryDrafts[name]?.trim() ||
                categoryDrafts[name] === name
              }
            >
              Guardar
            </button>
          </form>
        ))}
        <small className="field-help">
          Al renombrar una categoría se actualizan los productos que la usan.
        </small>
      </section>
      <section className="panel profile">
        <h2>Estilos de publicación</h2>
        <p className="muted">
          Elegí el nombre que querés ver en Studio AI. Cada estilo está
          disponible para productos de cualquier categoría.
        </p>
        {styles.map((style) => (
          <form
            className="settings-row"
            key={style.id}
            onSubmit={(e) => {
              e.preventDefault();
              void onRenameStyle(style.id, styleDrafts[style.id] ?? style.name);
            }}
          >
            <label>
              Nombre del estilo
              <input
                aria-label={`Renombrar estilo ${style.name}`}
                maxLength={100}
                required
                value={styleDrafts[style.id] ?? style.name}
                onChange={(e) =>
                  setStyleDrafts((current) => ({
                    ...current,
                    [style.id]: e.target.value,
                  }))
                }
              />
            </label>
            <button
              className="secondary"
              disabled={
                busy ||
                !styleDrafts[style.id]?.trim() ||
                styleDrafts[style.id] === style.name
              }
            >
              Guardar
            </button>
          </form>
        ))}
        {!styles.length && (
          <p className="muted">Todavía no hay estilos disponibles.</p>
        )}
      </section>
    </div>
  );
}
