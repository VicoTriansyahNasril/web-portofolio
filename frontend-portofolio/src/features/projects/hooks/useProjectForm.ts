import { useState, useEffect, ChangeEvent, FormEvent } from "react";
import { Project, UpdateProjectDTO } from "../types";
import { slugify, isValidSlug } from "@/utils/slugify";
import { uploadFile } from "@/api/upload";
import { alert } from "@/utils/confirm";

interface UseProjectFormProps {
  initialData?: Partial<Project> | null;
  onSubmit: (data: UpdateProjectDTO) => Promise<void>;
}

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toISOString().split("T")[0] : "";

const emptyForm = () => ({
  title: "",
  slug: "",
  role: "",
  summary: "",
  body: "",
  tech_stack: "",
  demo_url: "",
  repo_url: "",
  cover_url: "",
  start_date: "",
  end_date: "",
  is_featured: false,
  status: "draft" as "draft" | "published",
  world: "", // legacy planet style, no longer editable; kept so saving does not clear the stored value
});

/** the project editor's form state */
export type ProjectFormData = ReturnType<typeof emptyForm>;

export function useProjectForm({ initialData, onSubmit }: UseProjectFormProps) {
  const [formData, setFormData] = useState<ProjectFormData>(emptyForm);

  const [gallery, setGallery] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [slugError, setSlugError] = useState("");

  useEffect(() => {
    if (initialData) {
      setFormData({
        title: initialData.title || "",
        slug: initialData.slug || "",
        role: initialData.role || "",
        summary: initialData.summary || "",
        body: initialData.body || "",
        tech_stack: initialData.tech_stack || "",
        demo_url: initialData.demo_url || "",
        repo_url: initialData.repo_url || "",
        cover_url: initialData.cover_url || "",
        start_date: formatDate(initialData.start_date),
        end_date: formatDate(initialData.end_date),
        is_featured: initialData.is_featured || false,
        status: initialData.status || "draft",
        world: initialData.world || "",
      });
      if (Array.isArray(initialData.gallery)) {
        setGallery(initialData.gallery);
      }
    }
  }, [initialData]);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === "title" && !initialData?.id) {
      const genSlug = slugify(value);
      setFormData((prev) => ({ ...prev, slug: genSlug }));
      validateSlug(genSlug);
    }
    if (name === "slug") validateSlug(value);
  };

  const handleCheckbox = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.checked }));
  };

  const validateSlug = (val: string) => {
    if (!val) setSlugError("Slug required");
    else if (!isValidSlug(val)) setSlugError("Invalid format");
    else setSlugError("");
  };

  const handleUploadGallery = async (files: FileList | null) => {
    if (!files?.length) return;
    setLoading(true);
    try {
      const urls = await Promise.all(Array.from(files).map(uploadFile));
      setGallery((prev) => [...prev, ...urls]);
    } catch (error) {
      console.error(error);
      void alert({
        title: "Error",
        text: "Failed to upload images.",
        icon: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      void alert({
        title: "Validation Error",
        text: "Title is required.",
        icon: "warning",
      });
      return;
    }
    if (!formData.slug.trim() || slugError) {
      void alert({
        title: "Validation Error",
        text: "Valid Slug is required.",
        icon: "warning",
      });
      return;
    }
    if (!formData.summary.trim()) {
      void alert({
        title: "Validation Error",
        text: "Summary is required.",
        icon: "warning",
      });
      return;
    }
    if (!formData.body.trim()) {
      void alert({
        title: "Validation Error",
        text: "Content Body is required.",
        icon: "warning",
      });
      return;
    }
    if (!formData.tech_stack.trim()) {
      void alert({
        title: "Validation Error",
        text: "Tech Stack is required.",
        icon: "warning",
      });
      return;
    }

    setLoading(true);
    try {
      await onSubmit({
        ...formData,
        start_date: formData.start_date
          ? new Date(formData.start_date).toISOString()
          : "",
        end_date: formData.end_date
          ? new Date(formData.end_date).toISOString()
          : "",
        gallery,
      });
    } finally {
      setLoading(false);
    }
  };

  return {
    formData,
    setFormData,
    gallery,
    setGallery,
    loading,
    setLoading,
    slugError,
    handleChange,
    handleCheckbox,
    handleUploadGallery,
    submit,
  };
}
