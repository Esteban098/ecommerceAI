"use client";
import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
type OriginalPhoto = { id: string; name: string; url?: string; kind: string };
export default function OriginalPhotos({
  photos,
  disabled,
  onUpload,
  onDelete,
}: {
  photos: OriginalPhoto[];
  disabled: boolean;
  onUpload: (files: FileList | null) => void;
  onDelete: (id: string) => void;
}) {
  const originals = photos.filter((photo) => photo.kind === "original");
  return (
    <section className="original-editor">
      <div className="section-title">
        <h3>Fotos originales</h3>
        <span>{originals.length} fotos</span>
      </div>
      <div className="photo-grid">
        {originals.map((photo) => (
          <div className="generated-tile" key={photo.id}>
            <a href={photo.url} target="_blank" rel="noreferrer">
              <img src={photo.url} alt={photo.name} />
            </a>
            <button
              type="button"
              className="image-delete icon-button danger-icon"
              disabled={disabled}
              aria-label={`Eliminar foto original ${photo.name}`}
              onClick={() => onDelete(photo.id)}
            >
              <Trash2 size={15} />
            </button>
            <span className="original-name" title={photo.name}>
              {photo.name}
            </span>
          </div>
        ))}
      </div>
      {!originals.length && (
        <p className="field-help">
          <ImageIcon size={15} /> Todavía no hay fotos originales.
        </p>
      )}
      <div className="upload-box">
        <Upload size={25} />
        <strong>Agregá o reemplazá las fotos del producto</strong>
        <p>JPG, PNG o WebP · Hasta 10 MB por imagen · Máximo 20 por carga</p>
        <div className="upload-buttons">
          <label className="secondary">
            Agregar imágenes
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={disabled}
              onChange={(e) => {
                onUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <label className="text-button">
            Cargar carpeta
            <input
              type="file"
              multiple
              {...({
                webkitdirectory: "",
                directory: "",
              } as React.InputHTMLAttributes<HTMLInputElement>)}
              disabled={disabled}
              onChange={(e) => {
                onUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>
      <small className="field-help">
        Las fotos se guardan o eliminan al usar estos controles. Cerrar el
        formulario no deshace esos cambios. Durante una generación, esperá a que
        termine para modificarlas.
      </small>
    </section>
  );
}
