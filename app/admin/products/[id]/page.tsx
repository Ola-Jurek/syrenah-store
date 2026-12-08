"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SizeChartEditor } from "@/components/admin/SizeChartEditor";
import {
  SizeStockFields,
  sizeStocksPayload,
  splitSizeLabels,
} from "@/components/admin/SizeStockFields";
import {
  draftsToSizeChart,
  parseSizeChart,
  sizeChartDraftError,
  sizeChartToDrafts,
  type SizeChartColumnDraft,
  type SizeChartRowDraft,
} from "@/lib/size-chart";
import {
  getAdminToken,
  promptAdminToken,
} from "@/lib/adminToken";
import { ImageFileSize } from "@/components/admin/ImageFileSize";

type Category = {
  id: string;
  namePl: string;
  nameEn: string;
  slug: string;
};

type Image = {
  id?: string;
  url: string;
  altPl: string;
  altEn: string;
  isPrimary: boolean;
  _delete?: boolean;
};

type DiscountAssignment = {
  id: string;
  code: string;
  namePl: string | null;
  type: "PERCENTAGE" | "FIXED";
  value: number;
  isActive: boolean;
};

type AvailableDiscount = {
  id: string;
  code: string;
  namePl: string | null;
  type: "PERCENTAGE" | "FIXED";
  value: number;
  isActive: boolean;
};

type Product = {
  id: string;
  namePl: string;
  nameEn: string;
  descriptionPl: string | null;
  descriptionEn: string | null;
  pricePln: number;
  priceEur: number;
  salePricePln: number | null;
  salePriceEur: number | null;
  stock: number;
  sku: string | null;
  slug: string;
  categoryId: string;
  category: Category;
  images: Image[];
  discounts: DiscountAssignment[];
  sizes?: unknown;
  sizeStocks?: Array<{ size: string; stock: number }>;
  colors?: unknown;
  sizeChart?: unknown;
};

type ProductResponse = {
  product: Product;
};

type CategoriesResponse = {
  categories: Category[];
};

type DiscountsResponse = {
  discounts: AvailableDiscount[];
};

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [availableDiscounts, setAvailableDiscounts] = useState<AvailableDiscount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ [key: number]: boolean }>({});
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    namePl: "",
    nameEn: "",
    descriptionPl: "",
    descriptionEn: "",
    pricePln: "",
    priceEur: "",
    salePricePln: "",
    salePriceEur: "",
    stock: "0",
    sku: "",
    slug: "",
    categoryId: "",
    sizes: "", // Tekst oddzielony przecinkami
    colors: "", // Tekst oddzielony przecinkami
    discountId: "",
  });

  const [images, setImages] = useState<Image[]>([]);
  const [sizeChartColumns, setSizeChartColumns] = useState<SizeChartColumnDraft[]>([]);
  const [sizeChartRows, setSizeChartRows] = useState<SizeChartRowDraft[]>([]);
  const [sizeChartInvalid, setSizeChartInvalid] = useState(false);
  const [sizeStocks, setSizeStocks] = useState<Record<string, string>>({});

  useEffect(() => {
    async function fetchData() {
      const token = getAdminToken();
      if (!token) {
        const promptedToken = promptAdminToken();
        if (!promptedToken) {
          setError("Brak tokena admina");
          setLoading(false);
          return;
        }
      }

      const finalToken = getAdminToken();
      if (!finalToken) return;

      try {
        // Fetch product, categories and discounts in parallel
        const [productRes, categoriesRes, discountsRes] = await Promise.all([
          fetch(`/api/admin/products/${id}`, {
            headers: { "x-admin-token": finalToken },
          }),
          fetch("/api/admin/categories", {
            headers: { "x-admin-token": finalToken },
          }),
          fetch("/api/admin/discounts", {
            headers: { "x-admin-token": finalToken },
          }),
        ]);

        if (productRes.status === 401 || categoriesRes.status === 401) {
          setError("Nieautoryzowany dostęp");
          setLoading(false);
          return;
        }

        if (productRes.status === 404) {
          setError("Produkt nie znaleziony");
          setLoading(false);
          return;
        }

        if (!productRes.ok || !categoriesRes.ok) {
          throw new Error("Błąd pobierania danych");
        }

        const productData: ProductResponse = await productRes.json();
        const categoriesData: CategoriesResponse = await categoriesRes.json();

        setProduct(productData.product);
        setCategories(categoriesData.categories);

        // Load available discounts
        if (discountsRes.ok) {
          const discountsData: DiscountsResponse = await discountsRes.json();
          setAvailableDiscounts(discountsData.discounts.filter((d) => d.isActive));
        }

        // Parsuj sizes i colors z JSON do tekstu oddzielonego przecinkami
        const sizesArray = productData.product.sizes 
          ? (Array.isArray(productData.product.sizes) ? productData.product.sizes : JSON.parse(productData.product.sizes as unknown as string))
          : [];
        const colorsArray = productData.product.colors
          ? (Array.isArray(productData.product.colors) ? productData.product.colors : JSON.parse(productData.product.colors as unknown as string))
          : [];

        // Pobierz aktualny discountId (pierwszy przypisany)
        const currentDiscountId = productData.product.discounts?.[0]?.id || "";

        // Set form data
        setFormData({
          namePl: productData.product.namePl,
          nameEn: productData.product.nameEn,
          descriptionPl: productData.product.descriptionPl || "",
          descriptionEn: productData.product.descriptionEn || "",
          pricePln: productData.product.pricePln.toString(),
          priceEur: productData.product.priceEur.toString(),
          salePricePln: productData.product.salePricePln?.toString() || "",
          salePriceEur: productData.product.salePriceEur?.toString() || "",
          stock: productData.product.stock.toString(),
          sku: productData.product.sku || "",
          slug: productData.product.slug,
          categoryId: productData.product.categoryId,
          sizes: sizesArray.join(", "),
          colors: colorsArray.join(", "),
          discountId: currentDiscountId,
        });
        const chartDraft = sizeChartToDrafts(parseSizeChart(productData.product.sizeChart));
        setSizeChartColumns(chartDraft.columns);
        setSizeChartRows(chartDraft.rows);
        const stockMap: Record<string, string> = {};
        for (const row of productData.product.sizeStocks ?? []) {
          stockMap[row.size] = String(row.stock);
        }
        setSizeStocks(stockMap);

        // Set images
        setImages(
          productData.product.images.map((img) => ({
            id: img.id,
            url: img.url,
            altPl: img.altPl || "",
            altEn: img.altEn || "",
            isPrimary: img.isPrimary,
          }))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Błąd pobierania danych");
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [id]);

  const handleImageChange = (
    visibleIndex: number,
    field: "url" | "altPl" | "altEn" | "isPrimary",
    value: string | boolean
  ) => {
    // Find actual index in full images array
    const visibleImages = images.filter((img) => !img._delete);
    const img = visibleImages[visibleIndex];
    if (!img) return;

    const actualIndex = images.findIndex((i) => i === img);
    if (actualIndex === -1) return;

    const newImages = [...images];
    newImages[actualIndex] = { ...newImages[actualIndex], [field]: value };
    setImages(newImages);
  };

  const handleAddImage = () => {
    setImages((prev) => {
      const hasVisible = prev.some((img) => !img._delete);
      return [
        ...prev,
        {
          url: "",
          altPl: "",
          altEn: "",
          isPrimary: !hasVisible,
        },
      ];
    });
  };

  const handleFileUpload = async (file: File, visibleIndex: number) => {
    const token = getAdminToken();
    if (!token) {
      setUploadError("Brak tokena admina");
      return;
    }

    setUploading((prev) => ({ ...prev, [visibleIndex]: true }));
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        headers: {
          "x-admin-token": token,
        },
        body: formData,
      });

      if (res.status === 401) {
        setUploadError("Nieautoryzowany dostęp");
        return;
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Błąd przesyłania pliku");
      }

      const data = await res.json();
      setImages((prev) => {
        const visible = prev.filter((img) => !img._delete);
        const target = visible[visibleIndex];
        if (!target) return prev;
        return prev.map((img) =>
          img === target ? { ...img, url: data.url } : img
        );
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Błąd przesyłania pliku");
    } finally {
      setUploading((prev) => ({ ...prev, [visibleIndex]: false }));
    }
  };

  /** Pierwsze zdjęcie: dodaj slot i od razu wgraj plik (bez race na pustym stanie). */
  const handleFirstFileUpload = async (file: File) => {
    const token = getAdminToken();
    if (!token) {
      setUploadError("Brak tokena admina");
      return;
    }

    const visibleIndex = 0;
    setImages([
      {
        url: "",
        altPl: "",
        altEn: "",
        isPrimary: true,
      },
    ]);
    setUploading({ [visibleIndex]: true });
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        headers: {
          "x-admin-token": token,
        },
        body: formData,
      });

      if (res.status === 401) {
        setUploadError("Nieautoryzowany dostęp");
        setImages([]);
        return;
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Błąd przesyłania pliku");
      }

      const data = await res.json();
      setImages([
        {
          url: data.url,
          altPl: "",
          altEn: "",
          isPrimary: true,
        },
      ]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Błąd przesyłania pliku");
      setImages([]);
    } finally {
      setUploading({ [visibleIndex]: false });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, visibleIndex: number) => {
    const file = e.target.files?.[0];
    if (!file) return;

    handleFileUpload(file, visibleIndex);
    e.target.value = "";
  };

  const handleRemoveImage = (index: number) => {
    // Find actual index in full images array (including deleted ones)
    const visibleImages = images.filter((img) => !img._delete);
    const img = visibleImages[index];
    if (!img) return;

    const actualIndex = images.findIndex((i) => i === img);
    if (actualIndex === -1) return;

    if (img.id) {
      // Mark for deletion
      const newImages = [...images];
      newImages[actualIndex] = { ...newImages[actualIndex], _delete: true };
      setImages(newImages);
    } else {
      // Remove new image
      setImages(images.filter((_, i) => i !== actualIndex));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const token = getAdminToken();
    if (!token) {
      setError("Brak tokena admina");
      setSaving(false);
      return;
    }

    if (Object.values(uploading).some(Boolean)) {
      setError("Poczekaj na zakończenie przesyłania zdjęcia");
      setSaving(false);
      return;
    }

    const chartError = sizeChartDraftError(sizeChartColumns, sizeChartRows);
    if (chartError) {
      setSizeChartInvalid(true);
      setError(chartError);
      setSaving(false);
      document.getElementById("size-chart-editor")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSizeChartInvalid(false);

    try {
      // Parsuj sizes i colors z tekstu oddzielonego przecinkami na tablice
      const sizesArray = splitSizeLabels(formData.sizes);
      const colorsArray = formData.colors
        ? formData.colors.split(",").map(c => c.trim()).filter(c => c.length > 0)
        : [];
      const sizeStockRows = sizeStocksPayload(formData.sizes, sizeStocks);
      const stockTotal = sizeStockRows.reduce((sum, row) => sum + row.stock, 0);

      // Puste URL: nowe pomijamy, istniejące w DB oznaczamy do usunięcia
      const imagesPayload = images
        .map((img) => {
          if (img._delete) return img;
          if (!img.url?.trim()) {
            if (img.id) return { ...img, _delete: true };
            return null;
          }
          return img;
        })
        .filter(Boolean);

      const body = {
        ...formData,
        pricePln: parseFloat(formData.pricePln),
        priceEur: parseFloat(formData.priceEur || formData.pricePln),
        salePricePln: formData.salePricePln ? parseFloat(formData.salePricePln) : null,
        salePriceEur: formData.salePriceEur ? parseFloat(formData.salePriceEur) : null,
        stock: sizesArray.length > 0 ? stockTotal : parseInt(formData.stock),
        sku: formData.sku || null,
        descriptionPl: formData.descriptionPl || null,
        descriptionEn: formData.descriptionEn || null,
        sizes: sizesArray.length > 0 ? sizesArray : null,
        sizeStocks: sizeStockRows,
        colors: colorsArray.length > 0 ? colorsArray : null,
        sizeChart: draftsToSizeChart(sizeChartColumns, sizeChartRows),
        images: imagesPayload,
        discountId: formData.discountId || null,
      };

      const res = await fetch(`/api/admin/products/${id}`, {
        method: "PATCH",
        headers: {
          "x-admin-token": token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        setError("Nieautoryzowany dostęp");
        setSaving(false);
        return;
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Błąd aktualizacji produktu");
      }

      router.push("/admin/products");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd aktualizacji produktu");
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Czy na pewno chcesz usunąć ten produkt?")) {
      return;
    }

    setDeleting(true);
    setError(null);

    const token = getAdminToken();
    if (!token) {
      setError("Brak tokena admina");
      setDeleting(false);
      return;
    }

    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "DELETE",
        headers: {
          "x-admin-token": token,
        },
      });

      if (res.status === 401) {
        setError("Nieautoryzowany dostęp");
        setDeleting(false);
        return;
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Błąd usuwania produktu");
      }

      router.push("/admin/products");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd usuwania produktu");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center text-black/40 py-12">Ładowanie...</div>
    );
  }

  if (error && !product) {
    return (
      <div className="max-w-4xl">
        <div className="text-center text-black/60 mb-4">{error}</div>
        <Button asChild variant="outline" className="border-black/20 text-black/70 hover:bg-black/5">
          <Link href="/admin/products">Wróć do listy</Link>
        </Button>
      </div>
    );
  }

  if (!product) {
    return null;
  }

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-medium text-black">Edytuj produkt</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleDelete}
            disabled={deleting}
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            {deleting ? "Usuwanie..." : "Usuń produkt"}
          </Button>
          <Button asChild variant="outline" className="border-black/20 text-black/70 hover:bg-black/5">
            <Link href="/admin/products">Anuluj</Link>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-3 bg-black/5 text-black/70 rounded-md text-sm border border-black/10">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <Card className="mb-6 border-black/10 bg-white">
          <CardHeader>
            <CardTitle className="text-black">Podstawowe informacje</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="namePl" className="text-black/70">
                Nazwa PL *
              </Label>
              <Input
                id="namePl"
                value={formData.namePl}
                onChange={(e) =>
                  setFormData({ ...formData, namePl: e.target.value })
                }
                required
                className="mt-1 border-black/20"
              />
            </div>

            <div>
              <Label htmlFor="nameEn" className="text-black/70">
                Nazwa EN
              </Label>
              <Input
                id="nameEn"
                value={formData.nameEn}
                onChange={(e) =>
                  setFormData({ ...formData, nameEn: e.target.value })
                }
                className="mt-1 border-black/20"
              />
            </div>

            <div>
              <Label htmlFor="slug" className="text-black/70">
                Slug *
              </Label>
              <Input
                id="slug"
                value={formData.slug}
                onChange={(e) =>
                  setFormData({ ...formData, slug: e.target.value })
                }
                required
                className="mt-1 border-black/20 font-mono text-sm"
              />
            </div>

            <div>
              <Label htmlFor="categoryId" className="text-black/70">
                Kategoria *
              </Label>
              <select
                id="categoryId"
                value={formData.categoryId}
                onChange={(e) =>
                  setFormData({ ...formData, categoryId: e.target.value })
                }
                required
                className="mt-1 w-full px-3 py-2 border border-black/20 rounded-md bg-white text-black focus:outline-none focus:ring-1 focus:ring-black/20"
              >
                <option value="">Wybierz kategorię</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.namePl}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-6 border-black/10 bg-white">
          <CardHeader>
            <CardTitle className="text-black">Opis</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="descriptionPl" className="text-black/70">
                Opis PL
              </Label>
              <textarea
                id="descriptionPl"
                value={formData.descriptionPl}
                onChange={(e) =>
                  setFormData({ ...formData, descriptionPl: e.target.value })
                }
                rows={4}
                className="mt-1 w-full px-3 py-2 border border-black/20 rounded-md bg-white text-black focus:outline-none focus:ring-1 focus:ring-black/20"
              />
            </div>

            <div>
              <Label htmlFor="descriptionEn" className="text-black/70">
                Opis EN
              </Label>
              <textarea
                id="descriptionEn"
                value={formData.descriptionEn}
                onChange={(e) =>
                  setFormData({ ...formData, descriptionEn: e.target.value })
                }
                rows={4}
                className="mt-1 w-full px-3 py-2 border border-black/20 rounded-md bg-white text-black focus:outline-none focus:ring-1 focus:ring-black/20"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="mb-6 border-black/10 bg-white">
          <CardHeader>
            <CardTitle className="text-black">Cena i stan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="pricePln" className="text-black/70">
                  Cena PLN *
                </Label>
                <Input
                  id="pricePln"
                  type="number"
                  step="0.01"
                  value={formData.pricePln}
                  onChange={(e) =>
                    setFormData({ ...formData, pricePln: e.target.value })
                  }
                  required
                  className="mt-1 border-black/20"
                />
              </div>

              <div>
                <Label htmlFor="priceEur" className="text-black/70">
                  Cena EUR
                </Label>
                <Input
                  id="priceEur"
                  type="number"
                  step="0.01"
                  value={formData.priceEur}
                  onChange={(e) =>
                    setFormData({ ...formData, priceEur: e.target.value })
                  }
                  className="mt-1 border-black/20"
                />
              </div>
            </div>

            {/* Ceny promocyjne */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="salePricePln" className="text-black/70">
                  Cena promocyjna PLN
                </Label>
                <Input
                  id="salePricePln"
                  type="number"
                  step="0.01"
                  value={formData.salePricePln}
                  onChange={(e) =>
                    setFormData({ ...formData, salePricePln: e.target.value })
                  }
                  placeholder="Zostaw puste, jeśli brak promocji"
                  className="mt-1 border-black/20"
                />
                <p className="text-xs text-black/40 mt-1">
                  Zostaw puste, jeśli brak promocji
                </p>
              </div>

              <div>
                <Label htmlFor="salePriceEur" className="text-black/70">
                  Cena promocyjna EUR
                </Label>
                <Input
                  id="salePriceEur"
                  type="number"
                  step="0.01"
                  value={formData.salePriceEur}
                  onChange={(e) =>
                    setFormData({ ...formData, salePriceEur: e.target.value })
                  }
                  placeholder="Zostaw puste, jeśli brak promocji"
                  className="mt-1 border-black/20"
                />
                <p className="text-xs text-black/40 mt-1">
                  Zostaw puste, jeśli brak promocji
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {splitSizeLabels(formData.sizes).length === 0 && (
              <div>
                <Label htmlFor="stock" className="text-black/70">
                  Stan magazynowy *
                </Label>
                <Input
                  id="stock"
                  type="number"
                  min={0}
                  value={formData.stock}
                  onChange={(e) =>
                    setFormData({ ...formData, stock: e.target.value })
                  }
                  required
                  className="mt-1 border-black/20"
                />
              </div>
              )}

              <div>
                <Label htmlFor="sku" className="text-black/70">
                  SKU
                </Label>
                <Input
                  id="sku"
                  value={formData.sku}
                  onChange={(e) =>
                    setFormData({ ...formData, sku: e.target.value })
                  }
                  className="mt-1 border-black/20 font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="sizes" className="text-black/70">
                  Rozmiary (oddzielone przecinkami, np. XS, S, M, L)
                </Label>
                <Input
                  id="sizes"
                  value={formData.sizes}
                  onChange={(e) =>
                    setFormData({ ...formData, sizes: e.target.value })
                  }
                  placeholder="XS, S, M, L"
                  className="mt-1 border-black/20"
                />
              </div>

              <div>
                <Label htmlFor="colors" className="text-black/70">
                  Kolory (oddzielone przecinkami, np. #FF0000, #00FF00)
                </Label>
                <Input
                  id="colors"
                  value={formData.colors}
                  onChange={(e) =>
                    setFormData({ ...formData, colors: e.target.value })
                  }
                  placeholder="#FF0000, #00FF00"
                  className="mt-1 border-black/20"
                />
              </div>
            </div>

            {splitSizeLabels(formData.sizes).length > 0 && (
              <div className="mt-4 border-t border-black/10 pt-4">
                <SizeStockFields
                  sizesText={formData.sizes}
                  values={sizeStocks}
                  onChange={setSizeStocks}
                />
                <p className="text-xs text-black/50 mt-2">
                  Łączny stan zapisany wcześniej: {formData.stock || "0"}. Rozpisz go na rozmiary powyżej i zapisz produkt.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <SizeChartEditor
          columns={sizeChartColumns}
          rows={sizeChartRows}
          sizesText={formData.sizes}
          showSizeError={sizeChartInvalid}
          onColumnsChange={setSizeChartColumns}
          onRowsChange={setSizeChartRows}
        />

        {/* Rabat */}
        <Card className="mb-6 border-black/10 bg-white">
          <CardHeader>
            <CardTitle className="text-black">Rabat</CardTitle>
          </CardHeader>
          <CardContent>
            <div>
              <Label htmlFor="discountId" className="text-black/70">
                Przypisz rabat
              </Label>
              <select
                id="discountId"
                value={formData.discountId}
                onChange={(e) =>
                  setFormData({ ...formData, discountId: e.target.value })
                }
                className="mt-1 w-full px-3 py-2 border border-black/20 rounded-md bg-white text-black focus:outline-none focus:ring-1 focus:ring-black/20"
              >
                <option value="">Brak rabatu</option>
                {availableDiscounts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.namePl || ""} ({d.type === "PERCENTAGE" ? `${d.value}%` : `${d.value} PLN`})
                  </option>
                ))}
              </select>
              <p className="text-xs text-black/40 mt-1">
                Rabat zostanie automatycznie zastosowany do ceny bazowej produktu
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-6 border-black/10 bg-white">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-black">Zdjęcia</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddImage}
                className="border-black/20 text-black/70 hover:bg-black/5"
              >
                Dodaj zdjęcie
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {uploadError && (
              <div className="p-3 bg-red-50 text-red-600 rounded-md text-sm border border-red-200">
                {uploadError}
              </div>
            )}
            {images.filter((img) => !img._delete).length === 0 ? (
              <div className="space-y-4">
                <p className="text-sm text-black/50">Brak zdjęć</p>
                <div>
                  <Label htmlFor="file-upload-edit-new" className="text-black/70">
                    Wybierz plik
                  </Label>
                  <Input
                    id="file-upload-edit-new"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleFirstFileUpload(file);
                      }
                      e.target.value = "";
                    }}
                    className="mt-1 border-black/20"
                  />
                </div>
              </div>
            ) : (
              images
                .filter((img) => !img._delete)
                .map((img, index) => {
                  return (
                    <div
                      key={img.id || `new-${index}`}
                      className={`p-4 border rounded-lg space-y-3 ${
                        img._delete ? "opacity-50" : "border-black/10"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Label className="text-black/70">
                          Zdjęcie {index + 1}
                          {img.isPrimary && (
                            <span className="ml-2 text-xs text-black/50">
                              (Główne)
                            </span>
                          )}
                        </Label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleRemoveImage(index)}
                          className="border-black/20 text-black/70 hover:bg-black/5"
                        >
                          Usuń
                        </Button>
                      </div>
                      
                      {uploading[index] ? (
                        <div className="flex items-center justify-center py-8 border border-black/10 rounded bg-black/5">
                          <div className="text-center">
                            <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-black/20 border-t-black mb-2"></div>
                            <p className="text-sm text-black/60">Przesyłanie...</p>
                          </div>
                        </div>
                      ) : img.url ? (
                        <div className="space-y-2">
                          <img
                            src={img.url}
                            alt={img.altPl || "Preview"}
                            className="w-full h-48 object-cover rounded border border-black/10"
                          />
                          <ImageFileSize url={img.url} />
                        </div>
                      ) : (
                        <div>
                          <Label htmlFor={`file-upload-edit-${index}`} className="text-black/70">
                            Wybierz plik
                          </Label>
                          <Input
                            id={`file-upload-edit-${index}`}
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleFileSelect(e, index)}
                            className="mt-1 border-black/20"
                          />
                        </div>
                      )}
                      <div>
                        <Label
                          htmlFor={`img-url-${index}`}
                          className="text-black/70"
                        >
                          URL {img.url ? "(z Supabase)" : "*"}
                        </Label>
                        <Input
                          id={`img-url-${index}`}
                          value={img.url}
                          onChange={(e) =>
                            handleImageChange(index, "url", e.target.value)
                          }
                          placeholder="https://... lub wybierz plik powyżej"
                          className="mt-1 border-black/20"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label
                            htmlFor={`img-altPl-${index}`}
                            className="text-black/70"
                          >
                            Alt PL
                          </Label>
                          <Input
                            id={`img-altPl-${index}`}
                            value={img.altPl}
                            onChange={(e) =>
                              handleImageChange(
                                index,
                                "altPl",
                                e.target.value
                              )
                            }
                            className="mt-1 border-black/20"
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor={`img-altEn-${index}`}
                            className="text-black/70"
                          >
                            Alt EN
                          </Label>
                          <Input
                            id={`img-altEn-${index}`}
                            value={img.altEn}
                            onChange={(e) =>
                              handleImageChange(
                                index,
                                "altEn",
                                e.target.value
                              )
                            }
                            className="mt-1 border-black/20"
                          />
                        </div>
                      </div>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          id={`img-primary-${index}`}
                          checked={img.isPrimary}
                          onChange={(e) =>
                            handleImageChange(
                              index,
                              "isPrimary",
                              e.target.checked
                            )
                          }
                          className="mr-2"
                        />
                        <Label
                          htmlFor={`img-primary-${index}`}
                          className="text-black/70"
                        >
                          Główne zdjęcie
                        </Label>
                      </div>
                    </div>
                  );
                })
            )}
          </CardContent>
        </Card>

        <div className="flex gap-4">
          <Button
            type="submit"
            disabled={saving}
            className="bg-black text-white hover:bg-black/90 disabled:opacity-50"
          >
            {saving ? "Zapisywanie..." : "Zapisz zmiany"}
          </Button>
          <Button
            type="button"
            variant="outline"
            asChild
            className="border-black/20 text-black/70 hover:bg-black/5"
          >
            <Link href="/admin/products">Anuluj</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
