import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Paper,
  Stack,
  Typography,
  CircularProgress,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { experienceAPI } from "@/features/experiences/api/experienceAPI";
import { Experience, ExperienceDTO } from "@/features/experiences/types";
import ExperienceFormModal from "@/features/experiences/components/ExperienceFormModal";
import SortableList from "@/components/ui/SortableList";
import { confirm, alert } from "@/utils/confirm";
import { apiErrorMessage } from "@/utils/apiError";
import { monthOf } from "@/utils/monthDate";

const formatMonth = (iso: string) =>
  monthOf(iso)?.toLocaleDateString("id-ID", {
    year: "numeric",
    month: "long",
    timeZone: "UTC",
  }) ?? "";

export default function AdminExperiences() {
  const [items, setItems] = useState<Experience[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Experience | null>(null);

  const loadItems = useCallback(async () => {
    try {
      setItems(await experienceAPI.getAllAdmin());
      setLoadError("");
    } catch (err) {
      setLoadError(apiErrorMessage(err, "Gagal memuat experiences."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleDelete = async (item: Experience) => {
    const res = await confirm({ title: `Delete "${item.title}"?` });
    if (!res.isConfirmed) return;
    try {
      await experienceAPI.delete(item.id);
      await loadItems();
    } catch (err) {
      await alert({
        title: "Error",
        icon: "error",
        text: apiErrorMessage(err, "Failed to delete."),
      });
    }
  };

  const handleSubmit = async (values: Partial<ExperienceDTO>) => {
    try {
      if (editingItem) await experienceAPI.update(editingItem.id, values);
      else await experienceAPI.create(values);
      setIsModalOpen(false);
      setEditingItem(null);
      await loadItems();
    } catch (err) {
      await alert({
        title: "Error",
        icon: "error",
        text: apiErrorMessage(err, "Failed to save."),
      });
    }
  };

  const handleReorder = async (newOrder: Experience[]) => {
    const prev = items;
    setItems(newOrder);
    try {
      await experienceAPI.reorder(
        newOrder.map((item, index) => ({ id: item.id, sort_order: index })),
      );
    } catch (err) {
      setItems(prev);
      await alert({
        title: "Error",
        icon: "error",
        text: apiErrorMessage(err, "Gagal menyimpan urutan."),
      });
    }
  };

  if (loading)
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );

  return (
    <Box sx={{ maxWidth: 980, mx: "auto" }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 3 }}
      >
        <Typography variant="h5" fontWeight={800}>
          Manage Experiences
        </Typography>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => {
            setEditingItem(null);
            setIsModalOpen(true);
          }}
        >
          Add
        </Button>
      </Stack>

      {loadError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => void loadItems()}
            >
              Retry
            </Button>
          }
        >
          {loadError}
        </Alert>
      )}

      {!loadError && items.length === 0 && (
        <Paper sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            Belum ada experience. Tambahkan yang pertama.
          </Typography>
        </Paper>
      )}

      <SortableList
        items={items}
        getId={(i) => i.id}
        onReorder={handleReorder}
        onEdit={(i) => {
          setEditingItem(i);
          setIsModalOpen(true);
        }}
        onDelete={(i) => void handleDelete(i)}
        renderItem={(item) => (
          <>
            <Typography variant="h6" fontWeight={600}>
              {item.title}
            </Typography>
            <Typography color="text.secondary">
              {item.entity_name} · {item.type}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatMonth(item.start_date)} –{" "}
              {item.end_date ? formatMonth(item.end_date) : "Sekarang"}
            </Typography>
          </>
        )}
      />

      <ExperienceFormModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmit}
        initialData={editingItem}
      />
    </Box>
  );
}
