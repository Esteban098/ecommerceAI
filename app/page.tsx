"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Package,
  Trash2,
  Layers3,
  Sparkles,
  Search,
  Plus,
  ChevronRight,
  Upload,
  Download,
  UserRound,
  LogOut,
  X,
  Image as ImageIcon,
  Check,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
  Box,
  ArrowUpRight,
} from "lucide-react";
import { browserDB, configured } from "@/lib/supabase";
import { productSchema } from "@/lib/contracts";
import { processedProductIds, categoryLabel } from "@/lib/catalog";
import CatalogSettings from "./catalog-settings";
import OriginalPhotos from "./original-photos";
import { createArchiveParts, type ArchiveEntry } from "@/lib/archives";
import type { Session } from "@supabase/supabase-js";
type Product = {
  product_images?: Array<{
    path: string;
    kind: string;
    job_id?: string | null;
  }>;
  id: string;
  sku: string;
  code: string;
  title: string;
  description: string;
  notes: string;
  stock: number;
  category: string;
};
type Photo = {
  id: string;
  path: string;
  name: string;
  kind: string;
  job_id: string | null;
  url?: string;
};
type Job = {
  id: string;
  product_id: string;
  status: string;
  image_type: string;
  style_id: string | null;
  style_name: string | null;
  expected_images: number | null;
  error: string | null;
  created_at: string;
};
type PublicationStyle = {
  id: string;
  name: string;
  description: string;
  category: string | null;
  image_count: number;
  workflow_count: number;
};
const demoStyles: PublicationStyle[] = [
  {
    id: "opticas",
    name: "Ópticas",
    description: "Publicación de ópticas automotrices con fotos originales.",
    category: "opticas",
    image_count: 6,
    workflow_count: 1,
  },
];
const empty = {
  sku: "",
  code: "",
  title: "",
  description: "",
  notes: "",
  stock: 0,
  category: "",
};
const samples: Product[] = [
  {
    ...empty,
    category: "opticas",
    id: "demo-1",
    sku: "OP101629",
    code: "OP101629",
    title: "Óptica delantera · lado derecho",
    description:
      "Óptica de reposición. Completá marca, modelo, años de compatibilidad y características verificadas antes de generar.",
    stock: 12,
  },
  {
    ...empty,
    category: "opticas",
    id: "demo-2",
    sku: "OP101630",
    code: "OP101630",
    title: "Óptica delantera · lado izquierdo",
    description: "Conjunto óptico de reposición para vehículo.",
    stock: 8,
  },
  {
    ...empty,
    category: "opticas",
    id: "demo-3",
    sku: "OP081623",
    code: "OP081623",
    title: "Óptica principal · lado derecho",
    description: "Producto de muestra para explorar el catálogo.",
    stock: 3,
  },
  {
    ...empty,
    category: "opticas",
    id: "demo-4",
    sku: "OP081624",
    code: "OP081624",
    title: "Óptica principal · lado izquierdo",
    description: "Producto de muestra para explorar el catálogo.",
    stock: 0,
  },
];
function Lamp({ variant = 0 }: { variant?: number }) {
  return (
    <svg
      viewBox="0 0 360 220"
      className={`lamp lamp-${variant % 3}`}
      aria-label="Ilustración de óptica de automóvil"
      role="img"
    >
      <defs>
        <linearGradient id={`body${variant}`} x2=".5" y2="1">
          <stop stopColor="#78858d" />
          <stop offset=".4" stopColor="#26353d" />
          <stop offset="1" stopColor="#101c24" />
        </linearGradient>
        <linearGradient id={`glass${variant}`}>
          <stop stopColor="#e5edf1" />
          <stop offset=".45" stopColor="#a4b7c5" />
          <stop offset=".8" stopColor="#f1f6f8" />
          <stop offset="1" stopColor="#69818e" />
        </linearGradient>
      </defs>
      <ellipse
        cx="180"
        cy="185"
        rx="132"
        ry="10"
        fill="#16303d"
        opacity=".09"
      />
      <path
        d="M43 132 66 80Q73 65 99 68L284 93Q308 99 314 123L299 161Q290 174 269 172L72 157Q44 153 43 132"
        fill={`url(#body${variant})`}
        stroke="#223842"
        strokeWidth="3"
      />
      <path
        d="M61 125 80 85 279 109Q293 112 295 127L283 150 82 140Z"
        fill={`url(#glass${variant})`}
        stroke="#c7d5dd"
        strokeWidth="3"
      />
      <ellipse
        cx="131"
        cy="116"
        rx="35"
        ry="26"
        fill="#344955"
        stroke="#e9f0f3"
        strokeWidth="6"
      />
      <ellipse
        cx="131"
        cy="116"
        rx="22"
        ry="19"
        fill="#a6bccb"
        stroke="#6d8797"
        strokeWidth="5"
      />
      <ellipse cx="131" cy="116" rx="13" ry="13" fill="#dae8f0" />
      <path
        d="m181 100 54 8 15 29-66-5Z"
        fill="#637f91"
        stroke="#eef5f9"
        strokeWidth="4"
      />
      <path d="m259 112 23 5 4 13-26 9Z" fill="#e5b867" />
      <path d="m73 145 201 16" stroke="#dbe8ed" strokeWidth="3" />
      <path
        d="m67 78 18-13 17 3m167 21 11-9 15 8"
        fill="none"
        stroke="#31434c"
        strokeWidth="7"
      />
    </svg>
  );
}
export default function Home() {
  const db = useMemo(() => (configured ? browserDB() : null), []);
  const dialogRef = useRef<HTMLElement | null>(null);
  const [session, setSession] = useState<Session | null>(null),
    [authReady, setAuthReady] = useState(false),
    [demo, setDemo] = useState(false);
  const [styles, setStyles] = useState<PublicationStyle[]>([]);
  const [categories, setCategories] = useState<string[]>([
    "general",
    "opticas",
  ]);
  const [styleNames, setStyleNames] = useState<Record<string, string>>({});
  const [newCategory, setNewCategory] = useState("");
  const [archiveLinks, setArchiveLinks] = useState<
    Array<{ url: string; name: string }>
  >([]);
  const [view, setView] = useState("Productos"),
    [products, setProducts] = useState<Product[]>([]),
    [jobs, setJobs] = useState<Job[]>([]),
    [photos, setPhotos] = useState<Photo[]>([]);
  const [checkedProducts, setCheckedProducts] = useState<string[]>([]);
  const [checkedPhotos, setCheckedPhotos] = useState<string[]>([]);
  const [checkedJobs, setCheckedJobs] = useState<string[]>([]);
  const [bulkLinks, setBulkLinks] = useState<
    Array<{ url: string; name: string }>
  >([]);
  const [downloadProgress, setDownloadProgress] = useState("");
  const bulkURLs = useRef<string[]>([]);
  const bulkController = useRef<AbortController | null>(null);
  const photoLoadSequence = useRef(0);
  const photoLoadProduct = useRef<string | null>(null);
  const demoPhotoStore = useRef<Record<string, Photo[]>>({});
  const demoURLs = useRef<string[]>([]);
  useEffect(
    () => () => {
      bulkController.current?.abort();
      [...bulkURLs.current, ...demoURLs.current].forEach((url) =>
        URL.revokeObjectURL(url),
      );
    },
    [],
  );
  useEffect(() => {
    bulkController.current?.abort();
    bulkURLs.current.forEach((url) => URL.revokeObjectURL(url));
    bulkURLs.current = [];
    demoURLs.current.forEach((url) => URL.revokeObjectURL(url));
    demoURLs.current = [];
    demoPhotoStore.current = {};
    setBulkLinks([]);
    setCheckedJobs([]);
    setDownloadProgress("");
  }, [session?.user.id, demo]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Product | null>(null),
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState<Product | typeof empty>(empty);
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [styleId, setStyleId] = useState("opticas");
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [register, setRegister] = useState(false),
    [displayName, setDisplayName] = useState("");
  useEffect(() => {
    if (!selected && !editing) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() =>
      dialogRef.current
        ?.querySelector<HTMLElement>("input,button,select,textarea,a[href]")
        ?.focus(),
    );
    function handle(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        setEditing(false);
        setSelected(null);
      }
      if (e.key === "Tab") {
        const nodes = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
          ) || [],
        );
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", handle);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [Boolean(selected), editing, busy]);
  useEffect(() => {
    if (!db) {
      setAuthReady(true);
      return;
    }
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = db.auth.onAuthStateChange((_, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);
  async function load() {
    if (!db || !session) return;
    setLoading(true);
    try {
      const [p, j, catalog, categoryRows, preferences] = await Promise.all([
        db
          .from("products")
          .select("*,product_images(path,kind,job_id)")
          .order("created_at", { ascending: false }),
        db
          .from("generation_jobs")
          .select(
            "id,product_id,status,image_type,style_id,style_name,expected_images,error,created_at",
          )
          .order("created_at", { ascending: false }),
        db
          .from("publication_styles")
          .select("id,name,description,category,image_count,workflow_count")
          .eq("active", true)
          .order("name"),
        db.from("product_categories").select("name").order("name"),
        db.from("publication_style_preferences").select("style_id,name"),
      ]);
      if (
        p.error ||
        j.error ||
        catalog.error ||
        categoryRows.error ||
        preferences.error
      )
        throw (
          p.error ||
          j.error ||
          catalog.error ||
          categoryRows.error ||
          preferences.error
        );
      setStyles(catalog.data || []);
      setCategories(
        Array.from(
          new Set([
            ...(categoryRows.data || []).map((row) => row.name),
            ...(p.data || []).map((row) => row.category).filter(Boolean),
          ]),
        ).sort((a, b) => a.localeCompare(b)),
      );
      setStyleNames(
        Object.fromEntries(
          (preferences.data || []).map((row) => [row.style_id, row.name]),
        ),
      );
      setProducts(p.data || []);
      setCheckedProducts((ids) =>
        ids.filter((id) => p.data?.some((product) => product.id === id)),
      );
      setJobs(j.data || []);
      setCheckedJobs((ids) =>
        ids.filter(
          (id) =>
            j.data?.some(
              (job) => job.id === id && job.status !== "processing",
            ) &&
            p.data?.some((product) =>
              product.product_images?.some(
                (photo: { kind: string; job_id: string | null }) =>
                  photo.kind === "generated" && photo.job_id === id,
              ),
            ),
        ),
      );
      const originals = (p.data || [])
        .map((product) => ({
          id: product.id,
          path: product.product_images?.find(
            (photo: { kind: string; path: string }) =>
              photo.kind === "original",
          )?.path,
        }))
        .filter((item) => item.path);
      if (originals.length) {
        const { data: signed } = await db.storage
          .from("product-images")
          .createSignedUrls(
            originals.map((item) => item.path),
            3600,
          );
        const thumbs: Record<string, string> = {};
        signed?.forEach((image, index) => {
          if (image.signedUrl) thumbs[originals[index].id] = image.signedUrl;
        });
        setThumbnails(thumbs);
      } else setThumbnails({});
    } catch {
      setMessage(
        "No pudimos cargar el catálogo. Verificá la conexión y la migración de Supabase.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (session) void load();
    else if (!demo) {
      setProducts([]);
      setJobs([]);
      setThumbnails({});
      setStyleNames({});
      setCategories([]);
      setSelected(null);
    }
  }, [session, demo]);
  async function loadPhotos(productId: string) {
    const sequence = ++photoLoadSequence.current;
    if (photoLoadProduct.current !== productId) {
      setPhotos([]);
      photoLoadProduct.current = productId;
    }
    if (demo) {
      setPhotos([...(demoPhotoStore.current[productId] || [])]);
      return;
    }
    if (!db) {
      setPhotos([]);
      return;
    }
    const { data, error } = await db
      .from("product_images")
      .select("*")
      .eq("product_id", productId)
      .order("created_at");
    if (sequence !== photoLoadSequence.current) return;
    if (error) {
      setMessage("No pudimos cargar las imágenes.");
      return;
    }
    const items = await Promise.all(
      (data || []).map(async (p) => {
        const { data } = await db.storage
          .from("product-images")
          .createSignedUrl(p.path, 3600);
        return { ...p, url: data?.signedUrl };
      }),
    );
    if (sequence !== photoLoadSequence.current) return;
    setPhotos(items);
    setCheckedPhotos((ids) =>
      ids.filter((id) =>
        items.some((photo) => photo.id === id && photo.kind === "generated"),
      ),
    );
  }
  const editingProductId = editing && "id" in draft ? draft.id : null;
  useEffect(() => {
    if (editingProductId) void loadPhotos(editingProductId);
  }, [editingProductId]);
  useEffect(() => {
    setCheckedPhotos([]);
    setArchiveLinks([]);
    setPhotos([]);
    if (selected) void loadPhotos(selected.id);
  }, [selected?.id]);
  useEffect(() => {
    if (!session || !jobs.some((j) => j.status === "processing")) return;
    const timer = setInterval(() => {
      void load();
      if (selected) void loadPhotos(selected.id);
    }, 8000);
    return () => clearInterval(timer);
  }, [session, jobs.some((j) => j.status === "processing"), selected?.id]);
  function enterDemo() {
    setDemo(true);
    setProducts(samples);
    setStyles(demoStyles);
    setJobs([]);
    setMessage(
      "Modo de demostración: los cambios son temporales y no se envían a n8n.",
    );
  }
  async function auth(e: React.FormEvent) {
    e.preventDefault();
    if (!db) return;
    setBusy(true);
    try {
      const { error } = register
        ? await db.auth.signUp({ email, password })
        : await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (register)
        setMessage("Cuenta creada. Revisá tu correo para confirmar el acceso.");
    } catch {
      setMessage(
        register
          ? "No se pudo crear la cuenta. Usá un correo válido y una contraseña de al menos 8 caracteres."
          : "No pudimos iniciar sesión. Revisá tu correo y contraseña.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function api(path: string, options: RequestInit = {}) {
    const { data } = await db!.auth.getSession();
    if (!data.session) throw new Error("Tu sesión venció. Volvé a ingresar.");
    const res = await fetch(path, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${data.session.access_token}`,
      },
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || "La operación falló.");
    }
    return res;
  }
  async function addCategory(input: string): Promise<string | null> {
    const name = input.trim();
    if (!name || name.length > 80) {
      setMessage("Indicá una categoría de hasta 80 caracteres.");
      return null;
    }
    const existing = categories.find(
      (c) => c.toLocaleLowerCase() === name.toLocaleLowerCase(),
    );
    if (existing) return existing;
    setBusy(true);
    try {
      if (!demo) {
        const { error } = await db!.from("product_categories").insert({ name });
        if (error) throw error;
      }
      setCategories((current) =>
        [...current, name].sort((a, b) => a.localeCompare(b)),
      );
      setMessage("Categoría agregada.");
      return name;
    } catch {
      setMessage("No se pudo agregar la categoría. Puede que ya exista.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function renameCategory(oldName: string, input: string) {
    const name = input.trim();
    if (!name || name.length > 80) {
      setMessage("Indicá una categoría de hasta 80 caracteres.");
      return;
    }
    setBusy(true);
    try {
      if (!demo) {
        const { error } = await db!.rpc("rename_product_category", {
          old_name: oldName,
          new_name: name,
        });
        if (error) throw error;
      }
      setCategories((current) =>
        current.map((c) => (c === oldName ? name : c)),
      );
      setProducts((current) =>
        current.map((p) =>
          p.category === oldName ? { ...p, category: name } : p,
        ),
      );
      setSelected((current) =>
        current?.category === oldName
          ? { ...current, category: name }
          : current,
      );
      setMessage("Categoría y productos actualizados.");
    } catch {
      setMessage(
        "No se pudo renombrar la categoría. Verificá que el nombre no esté repetido.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function renameStyle(id: string, input: string) {
    const name = input.trim();
    if (!name || name.length > 100) {
      setMessage("Indicá un nombre de hasta 100 caracteres.");
      return;
    }
    setBusy(true);
    try {
      if (!demo) {
        const { error } = await db!
          .from("publication_style_preferences")
          .upsert({ owner_id: session!.user.id, style_id: id, name });
        if (error) throw error;
      }
      setStyleNames((current) => ({ ...current, [id]: name }));
      setMessage("Nombre del estilo actualizado.");
    } catch {
      setMessage("No se pudo cambiar el nombre del estilo.");
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const value = productSchema.parse(draft);
      if (demo) {
        if (
          products.some(
            (p) =>
              Boolean(value.sku) &&
              p.sku === value.sku &&
              p.id !== ("id" in draft ? draft.id : ""),
          )
        )
          throw new Error("Ya existe ese SKU.");
        const p = {
          ...value,
          id: "id" in draft ? draft.id : crypto.randomUUID(),
        };
        setProducts((current) => [p, ...current.filter((x) => x.id !== p.id)]);
        setSelected(p);
      } else {
        const result =
          "id" in draft
            ? await db!
                .from("products")
                .update(value)
                .eq("id", draft.id)
                .select()
                .single()
            : await db!.from("products").insert(value).select().single();
        if (result.error)
          throw new Error(
            "No se pudo guardar. Verificá que el SKU no esté repetido.",
          );
        setSelected(result.data);
        await load();
      }
      setEditing(false);
      setMessage("Producto guardado.");
    } catch (error) {
      setMessage(
        error instanceof Error && error.name === "ZodError"
          ? "Revisá los campos: título de al menos 3 caracteres y stock entero mayor o igual a cero."
          : error instanceof Error
            ? error.message
            : "Revisá los campos.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function upload(files: FileList | null, productId = selected?.id) {
    if (!files?.length || !productId) return;
    const list = Array.from(files);
    if (
      list.length > 20 ||
      list.some(
        (f) =>
          !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
          f.size > 10 * 1024 * 1024,
      )
    ) {
      setMessage(
        "Elegí hasta 20 imágenes JPG, PNG o WebP de hasta 10 MB cada una.",
      );
      return;
    }
    setBusy(true);
    try {
      if (demo) {
        const originals = list.map((file) => {
          const url = URL.createObjectURL(file);
          demoURLs.current.push(url);
          return {
            id: crypto.randomUUID(),
            path: "demo",
            name: file.name,
            kind: "original",
            job_id: null,
            url,
          };
        });
        demoPhotoStore.current[productId] = [
          ...(demoPhotoStore.current[productId] || []),
          ...originals,
        ];
        await loadPhotos(productId);
        setMessage(
          "Fotos agregadas a la demostración local. No se enviaron a Supabase.",
        );
        return;
      }
      for (const file of list) {
        const ext =
          file.type === "image/jpeg"
            ? "jpg"
            : file.type === "image/png"
              ? "png"
              : "webp";
        const path = `${session!.user.id}/${productId}/original/${crypto.randomUUID()}.${ext}`;
        const { error } = await db!.storage
          .from("product-images")
          .upload(path, file, { contentType: file.type });
        if (error) throw error;
        const { error: recordError } = await db!.from("product_images").insert({
          product_id: productId,
          path,
          name: file.name,
          kind: "original",
        });
        if (recordError) {
          await db!.storage.from("product-images").remove([path]);
          throw recordError;
        }
      }
      await loadPhotos(productId);
      await load();
      setMessage("Fotos originales guardadas.");
    } catch {
      setMessage(
        "No se completó la carga. Las fotos cargadas correctamente permanecen guardadas.",
      );
      await loadPhotos(productId);
    } finally {
      setBusy(false);
    }
  }
  async function generate() {
    if (demo) {
      setMessage(
        "Vista de demostración. La generación real estará disponible cuando conectemos Supabase y n8n.",
      );
      return;
    }
    setBusy(true);
    try {
      const response = await api("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selected!.id, styleId }),
      });
      const result = await response.json();
      setMessage(
        result.warning || "Generación enviada a n8n. Podés seguir trabajando.",
      );
      await load();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(job: Job) {
    setBusy(true);
    try {
      const response = await api(`/api/download?jobId=${job.id}`);
      const result = await response.json();
      const links = result.downloads || [
        { url: result.url, name: `${selected?.sku || "producto"}-AI.zip` },
      ];
      if (links.length > 1) {
        setArchiveLinks(links);
        setMessage(
          "La publicación se dividió en varios ZIP. Descargá cada parte desde los enlaces del producto.",
        );
        return;
      }
      setArchiveLinks([]);
      const url = links[0].url;
      const a = document.createElement("a");
      a.href = url;
      a.download = links[0].name;
      a.click();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function downloadMany(ids = checkedJobs) {
    if (!ids.length || busy) return;
    if (demo) {
      setMessage(
        "La descarga real requiere publicaciones guardadas. La demostración no usa Supabase.",
      );
      return;
    }
    const controller = new AbortController();
    bulkController.current = controller;
    setBusy(true);
    setDownloadProgress("Preparando descarga...");
    bulkURLs.current.forEach((url) => URL.revokeObjectURL(url));
    bulkURLs.current = [];
    setBulkLinks([]);
    const links: Array<{ url: string; name: string }> = [];
    try {
      const response = await api("/api/download", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobIds: ids }),
      });
      const { files } = (await response.json()) as { files: ArchiveEntry[] };
      await createArchiveParts(
        files,
        async (entry) => {
          const result = await fetch(entry.url, { signal: controller.signal });
          if (!result.ok)
            throw new Error(
              "No se pudo descargar una imagen. Volvé a intentar para renovar los enlaces.",
            );
          const blob = await result.blob();
          if (blob.size > 8 * 1024 * 1024)
            throw new Error("Una imagen supera los 8 MB.");
          return new Uint8Array(await blob.arrayBuffer());
        },
        (part) => {
          if (controller.signal.aborted) throw new Error("Descarga cancelada");
          const bytes = new Uint8Array(part.bytes);
          const url = URL.createObjectURL(
            new Blob([bytes], { type: "application/zip" }),
          );
          bulkURLs.current.push(url);
          links.push({ url, name: part.name });
          setBulkLinks([...links]);
        },
        (done, total) =>
          setDownloadProgress(`Preparando imágenes: ${done} de ${total}`),
      );
      if (links.length === 1) {
        const a = document.createElement("a");
        a.href = links[0].url;
        a.download = links[0].name;
        a.click();
      }
      setMessage(
        links.length === 1
          ? "Descarga lista: imágenes organizadas por producto y publicación."
          : "Descarga lista en varias partes. Descargá todos los ZIP desde los enlaces.",
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      setMessage(
        (error as Error).message +
          (links.length ? " Las partes ya preparadas siguen disponibles." : ""),
      );
    } finally {
      if (bulkController.current === controller) bulkController.current = null;
      setBusy(false);
      setDownloadProgress("");
    }
  }
  function toggleJob(id: string) {
    setCheckedJobs((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < 100
          ? [...current, id]
          : current,
    );
  }
  function toggleChoice(id: string, kind: "products" | "images") {
    const setter = kind === "products" ? setCheckedProducts : setCheckedPhotos;
    setter((ids) =>
      ids.includes(id)
        ? ids.filter((x) => x !== id)
        : ids.length < 100
          ? [...ids, id]
          : ids,
    );
  }
  async function deleteItems(
    kind: "products" | "images",
    ids: string[],
    photoProductId = selected?.id,
  ) {
    if (!ids.length || busy) return;
    const count = new Set(ids).size;
    const detail =
      kind === "products"
        ? `Se eliminarán ${count} producto(s), sus fotos originales, imágenes generadas e historial.`
        : `Se eliminarán ${count} imagen(es) seleccionada(s). Las publicaciones descargables usarán las imágenes restantes.`;
    if (
      !window.confirm(
        detail + "\nEsta acción no se puede deshacer. ¿Querés continuar?",
      )
    )
      return;
    setBusy(true);
    try {
      if (demo) {
        if (kind === "products") {
          setProducts((current) => current.filter((p) => !ids.includes(p.id)));
          if (selected && ids.includes(selected.id)) setSelected(null);
        } else {
          if (photoProductId)
            demoPhotoStore.current[photoProductId] = (
              demoPhotoStore.current[photoProductId] || []
            ).filter((photo) => !ids.includes(photo.id));
          setPhotos((current) =>
            current.filter((photo) => !ids.includes(photo.id)),
          );
        }
      } else {
        await api("/api/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, ids }),
        });
        await load();
        if (kind === "products" && selected && ids.includes(selected.id)) {
          setSelected(null);
          setPhotos([]);
        } else if (photoProductId) await loadPhotos(photoProductId);
      }
      setArchiveLinks([]);
      if (kind === "products") setCheckedProducts([]);
      else setCheckedPhotos([]);
      setMessage(
        `${count} ${kind === "products" ? "producto(s)" : "imagen(es)"} eliminado(s).`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo completar el borrado.",
      );
    } finally {
      setBusy(false);
    }
  }
  const filtered = products.filter(
    (p) =>
      `${p.title} ${p.sku} ${p.code}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "all" ||
        (filter === "available" && p.stock > 0) ||
        (filter === "low" && p.stock > 0 && p.stock <= 3) ||
        (filter === "empty" && p.stock === 0)),
  );
  const processedIds = processedProductIds(products, jobs);
  const availableStyles = styles.map((style) => ({
    ...style,
    name: styleNames[style.id] || style.name,
  }));
  const selectedStyle = availableStyles.find((style) => style.id === styleId);
  useEffect(() => {
    if (selected && !availableStyles.some((style) => style.id === styleId))
      setStyleId(availableStyles[0]?.id || "");
  }, [selected?.id, styles, styleId]);
  const publicationCounts = new Map<string, number>();
  products.forEach((product) =>
    product.product_images?.forEach((photo) => {
      if (photo.kind === "generated" && photo.job_id)
        publicationCounts.set(
          photo.job_id,
          (publicationCounts.get(photo.job_id) || 0) + 1,
        );
    }),
  );
  const downloadableJobs = jobs.filter(
    (job) =>
      job.status !== "processing" && (publicationCounts.get(job.id) || 0) > 0,
  );
  const visiblePublications = downloadableJobs.filter((job) => {
    const product = products.find((p) => p.id === job.product_id);
    return (
      product &&
      `${product.title} ${product.sku}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  const selectedJobs = jobs.filter((j) => j.product_id === selected?.id);
  const processing = selectedJobs.some((j) => j.status === "processing");
  function renderProduct(p: Product, i: number) {
    return (
      <div
        className={`product-card-wrap ${processedIds.has(p.id) ? "is-processed" : ""}`}
        key={p.id}
      >
        <label className="product-pick">
          <input
            type="checkbox"
            aria-label={`Seleccionar ${p.sku || p.title}`}
            checked={checkedProducts.includes(p.id)}
            disabled={
              busy ||
              (!checkedProducts.includes(p.id) && checkedProducts.length >= 100)
            }
            onChange={() => toggleChoice(p.id, "products")}
          />
        </label>
        <button
          className="product-card"
          key={p.id}
          onClick={() => setSelected(p)}
        >
          <div className="product-image">
            {demo ? (
              <Lamp variant={i} />
            ) : thumbnails[p.id] ? (
              <img
                className="product-thumb"
                src={thumbnails[p.id]}
                alt={p.title}
              />
            ) : (
              <div className="placeholder">
                <ImageIcon size={40} />
                <span>Abrir fotos del producto</span>
              </div>
            )}
            <span className="category-tag">{categoryLabel(p.category)}</span>
            {demo && <span className="illustration-tag">Ilustración</span>}
          </div>
          <div className="product-info">
            <span className="sku">{p.sku || "Sin SKU"}</span>
            {processedIds.has(p.id) && (
              <span className="processed-badge">
                <Sparkles size={13} /> Procesado con IA
              </span>
            )}
            <h3>{p.title}</h3>
            <div className="card-meta">
              <span
                className={`badge ${p.stock === 0 ? "out" : p.stock <= 3 ? "low" : ""}`}
              >
                {p.stock === 0 ? "Sin stock" : `${p.stock} en stock`}
              </span>
              <span className="card-open">
                Ver producto <ChevronRight size={14} />
              </span>
            </div>
          </div>
        </button>
        <button
          className="card-delete icon-button danger-icon"
          aria-label={`Eliminar producto ${p.sku || p.title}`}
          disabled={busy}
          onClick={() => deleteItems("products", [p.id])}
        >
          <Trash2 size={16} />
        </button>
      </div>
    );
  }
  if (!authReady)
    return (
      <main className="auth">
        <Loader2 className="spin" aria-label="Cargando" />
      </main>
    );
  if (!session && !demo)
    return (
      <main className="auth">
        <section className="auth-story">
          <div className="brand">
            <span className="brand-icon">
              <Layers3 size={23} />
            </span>
            eCommerce <b>AI</b>
          </div>
          <span className="eyebrow">MENOS TAREAS. MÁS POSIBILIDADES.</span>
          <h1>
            Tu próximo producto.
            <br />
            <em>Listo para vender.</em>
          </h1>
          <p>
            Organizá tu stock y convertí las fotos de tus productos en imágenes
            para tus publicaciones.
          </p>
          <div className="auth-art">
            <Lamp />
            <span>
              <Sparkles size={16} /> Un catálogo con más potencial
            </span>
          </div>
          <small>PRODUCTOS · STOCK · INTELIGENCIA ARTIFICIAL</small>
        </section>
        <section className="auth-form">
          <div className="auth-box">
            <span className="pill">TU ESPACIO DE TRABAJO</span>
            <h2>{register ? "Creá tu cuenta" : "Todo empieza acá"}</h2>
            <p>
              {register
                ? "Un lugar para todos tus productos."
                : "Ingresá para continuar con tu catálogo."}
            </p>
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            <form onSubmit={auth}>
              <label>
                Correo electrónico
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="vos@tuempresa.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Contraseña
                <input
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 8 : 1}
                  required
                  placeholder="Tu contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button className="primary full" disabled={busy || !configured}>
                {busy ? (
                  <Loader2 className="spin" size={18} />
                ) : register ? (
                  "Crear cuenta"
                ) : (
                  "Ingresar"
                )}
              </button>
            </form>
            <button
              className="text-button"
              onClick={() => {
                setRegister(!register);
                setMessage("");
              }}
            >
              {register ? "Ya tengo una cuenta" : "Crear una cuenta"}
            </button>
            {!configured && (
              <p className="setup-note">
                Supabase todavía no está conectado. Podés recorrer la plataforma
                en modo demostración.
              </p>
            )}
            <button className="secondary full" onClick={enterDemo}>
              Explorar demostración <ArrowUpRight size={16} />
            </button>
          </div>
        </section>
      </main>
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" onClick={(e) => e.preventDefault()}>
          <span className="brand-icon">
            <Layers3 size={21} />
          </span>
          eCommerce <b>AI</b>
        </a>
        <div className="workspace">
          <span className="workspace-logo">L</span>
          <div>
            <strong>Mi espacio de trabajo</strong>
            <small>{demo ? "Catálogo de demostración" : "Mi catálogo"}</small>
          </div>
        </div>
        <span className="nav-caption">GESTIONAR</span>
        <nav>
          {[
            ["Productos", Package],
            ["Stock", Box],
            ["Publicaciones AI", Sparkles],
            ["Perfil", UserRound],
          ].map(([label, Icon]) => (
            <button
              key={label as string}
              className={view === label ? "active" : ""}
              onClick={() => {
                setView(label as string);
                setSelected(null);
              }}
            >
              <Icon size={19} />
              {label as string}
              {label === "Publicaciones AI" && (
                <span className="nav-new">AI</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="tip">
            <Sparkles size={21} />
            <strong>De foto a publicación</strong>
            <p>
              Tus productos, tus estilos.
              <br />
              Elegí cómo querés publicarlos.
            </p>
          </div>
          <button
            className="account"
            onClick={async () => {
              if (db) await db.auth.signOut();
              setDemo(false);
              setProducts([]);
              setSelected(null);
              setMessage("");
            }}
          >
            <span className="avatar">
              {(session?.user.email || "Demo")[0].toUpperCase()}
            </span>
            <span>
              <strong>
                {demo
                  ? "Usuario de prueba"
                  : session?.user.user_metadata?.display_name || "Mi cuenta"}
              </strong>
              <small>{demo ? "Salir de demostración" : "Cerrar sesión"}</small>
            </span>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <span>
            Mi espacio <ChevronRight size={14} /> <strong>{view}</strong>
          </span>
          <span className="top-tag">
            {demo ? "Modo demostración" : "Espacio privado"}
          </span>
        </header>
        <div className="content">
          {message && (
            <div className="notice" role="status">
              <AlertCircle size={17} />
              <span>{message}</span>
              <button aria-label="Cerrar aviso" onClick={() => setMessage("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {(downloadProgress || bulkLinks.length > 0) && (
            <section className="archive-parts" aria-label="Descarga masiva">
              <h3>Fotos IA por producto</h3>
              {downloadProgress && <p role="status">{downloadProgress}</p>}
              {bulkLinks.map((link) => (
                <a
                  className="secondary"
                  key={link.url}
                  href={link.url}
                  download={link.name}
                >
                  <Download size={16} />
                  {link.name}
                </a>
              ))}
            </section>
          )}
          {view === "Perfil" ? (
            <>
              <div className="heading">
                <div>
                  <span className="eyebrow">TU CUENTA</span>
                  <h1>Perfil</h1>
                  <p>Los datos de tu espacio de trabajo.</p>
                </div>
              </div>
              <section className="panel profile">
                <div className="avatar large">
                  <UserRound />
                </div>
                <h2>Mi perfil</h2>
                <label>
                  Correo electrónico
                  <input
                    value={session?.user.email || "demo@ecommerce.ai"}
                    disabled
                  />
                </label>
                <label>
                  Nombre
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={
                      session?.user.user_metadata?.display_name || "Tu nombre"
                    }
                    maxLength={80}
                  />
                </label>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    if (demo) {
                      setMessage("Conectá Supabase para guardar tu perfil.");
                      return;
                    }
                    setBusy(true);
                    const { error } = await db!.auth.updateUser({
                      data: { display_name: displayName },
                    });
                    setMessage(
                      error
                        ? "No pudimos actualizar el perfil."
                        : "Perfil actualizado.",
                    );
                    setBusy(false);
                  }}
                >
                  Guardar cambios
                </button>
                <p className="muted">
                  Tus productos y archivos son privados para tu cuenta.
                </p>
              </section>
              <CatalogSettings
                categories={categories}
                styles={availableStyles}
                busy={busy}
                onAddCategory={addCategory}
                onRenameCategory={renameCategory}
                onRenameStyle={renameStyle}
              />
            </>
          ) : (
            <>
              <div className="heading">
                <div>
                  <span className="eyebrow">TU CATÁLOGO, EN UN SOLO LUGAR</span>
                  <h1>
                    {view === "Publicaciones AI"
                      ? "Tu estudio de publicaciones"
                      : view === "Stock"
                        ? "Control de stock"
                        : "Productos"}
                    <span className="count">{products.length}</span>
                  </h1>
                  <p>
                    {view === "Publicaciones AI"
                      ? "Transformá tus fotos en imágenes listas para publicar."
                      : view === "Stock"
                        ? "Conocé la disponibilidad de cada producto."
                        : "Organizá tus productos. El próximo paso lo hace la IA."}
                  </p>
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    setDraft(empty);
                    setMessage("");
                    setEditing(true);
                  }}
                >
                  <Plus size={18} />
                  Nuevo producto
                </button>
              </div>
              <section className="stats">
                <div>
                  <span>
                    Productos en catálogo
                    <Package size={19} />
                  </span>
                  <strong>{products.length}</strong>
                  <small>Todo tu inventario, organizado</small>
                </div>
                <div>
                  <span>
                    Unidades disponibles
                    <Box size={19} />
                  </span>
                  <strong>{products.reduce((n, p) => n + p.stock, 0)}</strong>
                  <small>
                    {products.filter((p) => p.stock === 0).length} productos sin
                    stock
                  </small>
                </div>
                <div>
                  <span>
                    Publicaciones generadas
                    <Sparkles size={19} />
                  </span>
                  <strong>
                    {jobs.filter((j) => j.status === "completed").length}
                    <small> publicaciones</small>
                  </strong>
                  <small>Imágenes según el estilo elegido</small>
                </div>
              </section>
              {view !== "Stock" && (
                <section className="ai-banner">
                  <div className="banner-icon">
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <span className="eyebrow">TU CATÁLOGO TIENE POTENCIAL</span>
                    <h2>De producto a publicación, en un clic.</h2>
                    <p>
                      Organizá tus productos y elegí un estilo para crear sus
                      imágenes de publicación.
                    </p>
                  </div>
                  <span className="banner-label">
                    Empezá desde un producto <ChevronRight size={16} />
                  </span>
                  <div className="banner-decoration">✳</div>
                </section>
              )}
              {view === "Publicaciones AI" && (
                <section className="publication-picker panel">
                  <header className="group-heading">
                    <h2>Publicaciones para descargar</h2>
                    <span>{visiblePublications.length}</span>
                  </header>
                  <p className="field-help">
                    Seleccioná hasta 100 publicaciones. El ZIP agrupa las fotos
                    en carpetas con el nombre de cada producto.
                  </p>
                  <div className="bulk-toolbar">
                    <label className="selection-label">
                      <input
                        type="checkbox"
                        disabled={busy || !visiblePublications.length}
                        checked={
                          visiblePublications.length > 0 &&
                          visiblePublications
                            .slice(0, 100)
                            .every((job) => checkedJobs.includes(job.id))
                        }
                        onChange={(e) =>
                          setCheckedJobs(
                            e.target.checked
                              ? visiblePublications
                                  .slice(0, 100)
                                  .map((job) => job.id)
                              : [],
                          )
                        }
                      />
                      Seleccionar publicaciones visibles
                    </label>
                    <span>{checkedJobs.length} seleccionadas</span>
                    <button
                      className="secondary"
                      disabled={busy || !checkedJobs.length}
                      onClick={() => void downloadMany()}
                    >
                      <Download size={16} />
                      Descargar seleccionadas
                    </button>
                  </div>
                  <div className="publication-rows">
                    {visiblePublications.map((job) => {
                      const product = products.find(
                        (p) => p.id === job.product_id,
                      )!;
                      return (
                        <label className="publication-row" key={job.id}>
                          <input
                            type="checkbox"
                            checked={checkedJobs.includes(job.id)}
                            disabled={
                              busy ||
                              (!checkedJobs.includes(job.id) &&
                                checkedJobs.length >= 100)
                            }
                            onChange={() => toggleJob(job.id)}
                          />
                          <span>
                            <strong>{product.title}</strong>
                            <small>
                              {job.style_name ||
                                styleNames[job.style_id || ""] ||
                                styles.find(
                                  (style) => style.id === job.style_id,
                                )?.name ||
                                "Publicación"}{" "}
                              ·{" "}
                              {new Date(job.created_at).toLocaleString("es-AR")}
                              {job.status === "failed"
                                ? " · Resultado parcial"
                                : ""}
                            </small>
                          </span>
                          <span>{publicationCounts.get(job.id)} fotos</span>
                        </label>
                      );
                    })}
                  </div>
                  {!visiblePublications.length && (
                    <p className="group-empty">
                      Todavía no hay publicaciones con imágenes disponibles en
                      esta selección.
                    </p>
                  )}
                </section>
              )}
              <section className="catalog">
                <div className="catalog-top">
                  <div className="tabs">
                    <button
                      className="selected"
                      onClick={() => setFilter("all")}
                    >
                      Todos los productos <span>{products.length}</span>
                    </button>
                  </div>
                  <div className="catalog-tools">
                    <div className="search">
                      <Search size={17} />
                      <input
                        aria-label="Buscar productos"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre o SKU..."
                      />
                    </div>
                    <div className="filter">
                      <SlidersHorizontal size={16} />
                      <select
                        aria-label="Filtrar por stock"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="all">Todo el stock</option>
                        <option value="available">Disponibles</option>
                        <option value="low">Stock bajo</option>
                        <option value="empty">Sin stock</option>
                      </select>
                    </div>
                  </div>
                </div>
                {products.length > 0 && (
                  <div className="bulk-toolbar">
                    <label className="selection-label">
                      <input
                        type="checkbox"
                        aria-label="Seleccionar productos visibles"
                        disabled={busy || !filtered.length}
                        checked={
                          filtered.length > 0 &&
                          filtered
                            .slice(0, 100)
                            .every((p) => checkedProducts.includes(p.id))
                        }
                        onChange={(e) =>
                          setCheckedProducts(
                            e.target.checked
                              ? filtered.slice(0, 100).map((p) => p.id)
                              : [],
                          )
                        }
                      />
                      Seleccionar visibles
                    </label>
                    <span>
                      {checkedProducts.length} seleccionados · máximo 100
                    </span>
                    <button
                      className="danger"
                      disabled={busy || !checkedProducts.length}
                      onClick={() => deleteItems("products", checkedProducts)}
                    >
                      <Trash2 size={16} />
                      Eliminar seleccionados
                    </button>
                  </div>
                )}
                {loading ? (
                  <div className="empty">
                    <Loader2 className="spin" />
                    Cargando catálogo...
                  </div>
                ) : !filtered.length ? (
                  <div className="empty">
                    <Package size={38} />
                    <h2>
                      {products.length
                        ? "Sin coincidencias"
                        : "Tu catálogo empieza acá"}
                    </h2>
                    <p>
                      {products.length
                        ? "Probá con otro nombre o SKU."
                        : "Agregá tu primer producto y cargá sus fotos originales."}
                    </p>
                    {!products.length && (
                      <button
                        className="primary"
                        onClick={() => {
                          setDraft(empty);
                          setMessage("");
                          setEditing(true);
                        }}
                      >
                        <Plus size={17} />
                        Crear primer producto
                      </button>
                    )}
                  </div>
                ) : view === "Stock" ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>
                            <span className="sr-only">Seleccionar</span>
                          </th>
                          <th>Producto</th>
                          <th>SKU</th>
                          <th>Disponible</th>
                          <th>Estado</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((p) => (
                          <tr
                            key={p.id}
                            className={
                              processedIds.has(p.id) ? "processed-row" : ""
                            }
                          >
                            <td>
                              <input
                                className="selection-checkbox"
                                type="checkbox"
                                aria-label={`Seleccionar ${p.sku || p.title}`}
                                checked={checkedProducts.includes(p.id)}
                                disabled={
                                  busy ||
                                  (!checkedProducts.includes(p.id) &&
                                    checkedProducts.length >= 100)
                                }
                                onChange={() => toggleChoice(p.id, "products")}
                              />
                            </td>
                            <td>
                              <strong>{p.title}</strong>
                              {processedIds.has(p.id) && (
                                <span className="processed-badge">
                                  Procesado con IA
                                </span>
                              )}
                            </td>
                            <td>{p.sku || "Sin SKU"}</td>
                            <td>{p.stock} unidades</td>
                            <td>
                              <span
                                className={`badge ${p.stock === 0 ? "out" : p.stock <= 3 ? "low" : ""}`}
                              >
                                {p.stock === 0
                                  ? "Sin stock"
                                  : p.stock <= 3
                                    ? "Stock bajo"
                                    : "Disponible"}
                              </span>
                            </td>
                            <td>
                              <button
                                className="text-button"
                                onClick={() => {
                                  setDraft(p);
                                  setMessage("");
                                  setEditing(true);
                                }}
                              >
                                Editar
                              </button>
                              <button
                                className="icon-button danger-icon"
                                disabled={busy}
                                aria-label={`Eliminar producto ${p.sku || p.title}`}
                                onClick={() => deleteItems("products", [p.id])}
                              >
                                <Trash2 size={17} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="catalog-groups">
                    {[
                      {
                        title: "Productos pendientes de procesar",
                        processed: false,
                      },
                      {
                        title: "Productos ya procesados con imágenes",
                        processed: true,
                      },
                    ].map((group) => {
                      const items = filtered.filter(
                        (p) => processedIds.has(p.id) === group.processed,
                      );
                      return (
                        <section
                          className="catalog-group"
                          key={group.title}
                          aria-label={group.title}
                        >
                          <header className="group-heading">
                            <h2>{group.title}</h2>
                            <span>{items.length}</span>
                          </header>
                          {items.length ? (
                            <div className="product-grid">
                              {items.map(renderProduct)}
                            </div>
                          ) : (
                            <p className="group-empty">
                              {group.processed
                                ? "Los productos aparecerán aquí cuando tengan imágenes generadas."
                                : "No hay productos pendientes en esta selección."}
                            </p>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
                <footer className="catalog-footer">
                  {filtered.length} productos{" "}
                  <span>Un catálogo ordenado. Más tiempo para crecer.</span>
                </footer>
              </section>
            </>
          )}
          <footer className="page-footer">
            eCommerce <b>AI</b>
            <span>Tu catálogo, listo para el siguiente paso.</span>
          </footer>
        </div>
      </main>
      {selected && !editing && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <section
            ref={dialogRef}
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Detalle de producto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-top">
              <span className="eyebrow">DETALLE DEL PRODUCTO</span>
              <button
                className="icon-button"
                aria-label="Cerrar producto"
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </div>
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            <span className="sku">
              {selected.sku || "Sin SKU"} ·{" "}
              {selected.code || "Sin código adicional"}
            </span>
            <h2>{selected.title}</h2>
            <div className="detail-meta">
              <span className="badge">{selected.stock} unidades</span>
              <button
                className="danger"
                disabled={busy || processing}
                onClick={() => deleteItems("products", [selected.id])}
              >
                <Trash2 size={16} />
                Eliminar producto
              </button>
              <button
                className="text-button"
                onClick={() => {
                  setDraft(selected);
                  setMessage("");
                  setEditing(true);
                }}
              >
                Editar producto
              </button>
            </div>
            <p className="description">
              {selected.description || "Todavía no hay una descripción."}
            </p>
            {selected.notes && (
              <div className="note">
                <strong>Comentarios internos</strong>
                <p>{selected.notes}</p>
              </div>
            )}
            <OriginalPhotos
              photos={photos}
              disabled={busy || processing}
              onUpload={(files) => void upload(files, selected.id)}
              onDelete={(id) => void deleteItems("images", [id], selected.id)}
            />
            <section className="generation-box">
              <span className="pill">
                <Sparkles size={14} /> ESTUDIO AI
              </span>
              <h3>Tu próxima publicación</h3>
              <p>
                Elegí cómo presentar este producto. Cada estilo utiliza sus
                flujos de n8n y define las imágenes que se van a crear.
              </p>
              <label>
                Estilo de publicación
                <select
                  value={styleId}
                  onChange={(e) => setStyleId(e.target.value)}
                >
                  {!availableStyles.length && (
                    <option value="">Sin estilos disponibles</option>
                  )}
                  {availableStyles.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name}
                    </option>
                  ))}
                </select>
              </label>
              {selectedStyle && (
                <div className="style-summary">
                  <strong>{selectedStyle.name}</strong>
                  <p>{selectedStyle.description}</p>
                  <span>
                    Configuración actual: {selectedStyle.image_count} imágenes ·{" "}
                    {selectedStyle.workflow_count}{" "}
                    {selectedStyle.workflow_count === 1 ? "flujo" : "flujos"}
                  </span>
                </div>
              )}
              <button
                className="primary full"
                disabled={busy || processing || !selectedStyle}
                onClick={generate}
              >
                {processing || busy ? (
                  <Loader2 size={18} className="spin" />
                ) : (
                  <Sparkles size={18} />
                )}{" "}
                {processing ? "Generación en curso" : "Crear publicaciones AI"}
              </button>
              <small>
                Revisá la fidelidad del producto y los requisitos del canal
                antes de publicar.
              </small>
            </section>
            <div className="section-title">
              <h3>Imágenes generadas por IA</h3>
              <span>
                {selectedJobs.filter((j) => j.status === "completed").length}{" "}
                publicaciones
              </span>
            </div>
            {photos.some((p) => p.kind === "generated") && (
              <div className="bulk-toolbar image-toolbar">
                <label className="selection-label">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar imágenes generadas"
                    disabled={busy}
                    checked={photos
                      .filter((p) => p.kind === "generated")
                      .slice(0, 100)
                      .every((p) => checkedPhotos.includes(p.id))}
                    onChange={(e) =>
                      setCheckedPhotos(
                        e.target.checked
                          ? photos
                              .filter((p) => p.kind === "generated")
                              .slice(0, 100)
                              .map((p) => p.id)
                          : [],
                      )
                    }
                  />
                  Seleccionar imágenes
                </label>
                <span>{checkedPhotos.length} seleccionadas · máximo 100</span>
                <button
                  className="danger"
                  disabled={busy || processing || !checkedPhotos.length}
                  onClick={() => deleteItems("images", checkedPhotos)}
                >
                  <Trash2 size={16} />
                  Eliminar seleccionadas
                </button>
              </div>
            )}
            {!selectedJobs.length && (
              <div className="empty compact">
                <ImageIcon size={28} />
                <p>
                  Acá aparecerán las publicaciones que crees para este producto.
                </p>
              </div>
            )}
            {archiveLinks.length > 0 && (
              <div className="archive-parts">
                <h3>Descargar publicación</h3>
                <p>
                  Este conjunto tiene varias partes por su tamaño. Los enlaces
                  duran cinco minutos.
                </p>
                {archiveLinks.map((link) => (
                  <a
                    className="secondary"
                    key={link.url}
                    href={link.url}
                    download={link.name}
                  >
                    <Download size={15} />
                    {link.name}
                  </a>
                ))}
              </div>
            )}
            {selectedJobs.some((job) =>
              downloadableJobs.some((item) => item.id === job.id),
            ) && (
              <button
                className="secondary"
                disabled={busy || !checkedJobs.length}
                onClick={() => void downloadMany()}
              >
                <Download size={16} />
                Descargar publicaciones seleccionadas ({checkedJobs.length})
              </button>
            )}
            {selectedJobs.map((j) => (
              <div className="job" key={j.id}>
                {downloadableJobs.some((job) => job.id === j.id) && (
                  <input
                    className="selection-checkbox"
                    type="checkbox"
                    aria-label={`Seleccionar publicación del ${new Date(j.created_at).toLocaleString("es-AR")}`}
                    checked={checkedJobs.includes(j.id)}
                    disabled={
                      busy ||
                      (!checkedJobs.includes(j.id) && checkedJobs.length >= 100)
                    }
                    onChange={() => toggleJob(j.id)}
                  />
                )}
                <div>
                  <strong>
                    {j.status === "completed"
                      ? photos.some((p) => p.job_id === j.id)
                        ? "Publicación lista"
                        : "Imágenes eliminadas"
                      : j.status === "failed"
                        ? "La generación falló"
                        : "Creando tus imágenes..."}
                  </strong>
                  <small>
                    {new Date(j.created_at).toLocaleString("es-AR")} ·{" "}
                    {j.style_name ||
                      styles.find((style) => style.id === j.style_id)?.name ||
                      "Ópticas"}{" "}
                    · {photos.filter((photo) => photo.job_id === j.id).length}
                    {j.expected_images ? ` / ${j.expected_images}` : ""}{" "}
                    imágenes
                  </small>
                </div>
                {j.status !== "processing" &&
                  photos.some((p) => p.job_id === j.id) && (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => download(j)}
                    >
                      <Download size={16} /> ZIP
                    </button>
                  )}
                {j.status !== "processing" &&
                  photos.some((p) => p.job_id === j.id) && (
                    <button
                      className="danger"
                      disabled={busy || processing}
                      onClick={() =>
                        deleteItems(
                          "images",
                          photos
                            .filter((p) => p.job_id === j.id)
                            .map((p) => p.id),
                        )
                      }
                    >
                      <Trash2 size={15} />
                      Eliminar imágenes
                    </button>
                  )}
                {j.status === "processing" && <Loader2 className="spin" />}
                {j.error && <p className="job-error">{j.error}</p>}
                <div className="photo-grid generated">
                  {photos
                    .filter((p) => p.job_id === j.id)
                    .map((p) => (
                      <div className="generated-tile" key={p.id}>
                        <label className="photo-pick">
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar imagen ${p.name}`}
                            checked={checkedPhotos.includes(p.id)}
                            disabled={
                              busy ||
                              (!checkedPhotos.includes(p.id) &&
                                checkedPhotos.length >= 100)
                            }
                            onChange={() => toggleChoice(p.id, "images")}
                          />
                        </label>
                        <a href={p.url} target="_blank" rel="noreferrer">
                          <img src={p.url} alt={p.name} />
                        </a>
                        <button
                          className="image-delete icon-button danger-icon"
                          disabled={busy || processing}
                          aria-label={`Eliminar imagen ${p.name}`}
                          onClick={() => deleteItems("images", [p.id])}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
      {editing && (
        <div className="overlay" onClick={() => !busy && setEditing(false)}>
          <section
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-top">
              <span className="eyebrow">BASE DE PRODUCTOS</span>
              <button
                className="icon-button"
                aria-label="Cerrar formulario"
                onClick={() => setEditing(false)}
              >
                <X />
              </button>
            </div>
            <h2 id="form-title">
              {"id" in draft
                ? "Editar producto"
                : "Un nuevo producto, nuevas posibilidades."}
            </h2>
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            {editingProductId && (
              <OriginalPhotos
                photos={photos}
                disabled={
                  busy ||
                  jobs.some(
                    (job) =>
                      job.product_id === editingProductId &&
                      job.status === "processing",
                  )
                }
                onUpload={(files) => void upload(files, editingProductId)}
                onDelete={(id) =>
                  void deleteItems("images", [id], editingProductId)
                }
              />
            )}
            <form onSubmit={save}>
              <label>
                Título del producto
                <input
                  autoFocus
                  required
                  minLength={3}
                  maxLength={180}
                  value={draft.title}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                  placeholder="Ej. Óptica delantera derecha"
                />
              </label>
              <div className="form-row">
                <label>
                  SKU (opcional)
                  <input
                    maxLength={80}
                    value={draft.sku}
                    onChange={(e) =>
                      setDraft({ ...draft, sku: e.target.value })
                    }
                    placeholder="OP101629"
                  />
                </label>
                <label>
                  Código del producto
                  <input
                    maxLength={80}
                    value={draft.code}
                    onChange={(e) =>
                      setDraft({ ...draft, code: e.target.value })
                    }
                    placeholder="Código interno / OEM"
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Cantidad en stock
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    step={1}
                    required
                    value={draft.stock}
                    onChange={(e) =>
                      setDraft({ ...draft, stock: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Categoría (opcional)
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value })
                    }
                  >
                    <option value="">Sin categoría</option>
                    {Array.from(
                      new Set([...categories, draft.category].filter(Boolean)),
                    ).map((name) => (
                      <option key={name} value={name}>
                        {categoryLabel(name)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="inline-category">
                <input
                  aria-label="Nombre de nueva categoría"
                  maxLength={80}
                  placeholder="Nueva categoría"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                />
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !newCategory.trim()}
                  onClick={async () => {
                    const name = await addCategory(newCategory);
                    if (name) {
                      setDraft((current) => ({ ...current, category: name }));
                      setNewCategory("");
                    }
                  }}
                >
                  Agregar categoría
                </button>
              </div>
              <small className="field-help">
                La categoría organiza tu catálogo. Todos los estilos están
                disponibles con cualquier categoría.
              </small>
              <label>
                Descripción
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  placeholder="Características, compatibilidad, marca, modelo y años..."
                />
              </label>
              <label>
                Comentarios adicionales
                <textarea
                  rows={2}
                  maxLength={3000}
                  value={draft.notes}
                  onChange={(e) =>
                    setDraft({ ...draft, notes: e.target.value })
                  }
                  placeholder="Notas internas del producto"
                />
              </label>
              {!editingProductId && (
                <p className="muted">
                  Podrás cargar las fotos después de guardar el producto.
                </p>
              )}
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setEditing(false)}
                >
                  Cancelar
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? (
                    <Loader2 size={17} className="spin" />
                  ) : (
                    <Check size={17} />
                  )}
                  Guardar producto
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
