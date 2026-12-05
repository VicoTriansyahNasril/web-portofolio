import { useState, useEffect, FormEvent } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Stack,
  Autocomplete,
} from "@mui/material";
import { Skill } from "../types";

interface SkillFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<Skill>) => Promise<void>;
  initialData?: Skill | null;
  /** existing group names, offered as suggestions so typos don't create new groups */
  groups?: string[];
}

export default function SkillFormModal({
  open,
  onClose,
  onSubmit,
  initialData,
  groups = [],
}: SkillFormModalProps) {
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialData?.name || "");
      setGroup(initialData?.group || "");
    }
  }, [initialData, open]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = name.trim();
    // reuse an existing group's exact spelling when only the case differs
    const g =
      groups.find((x) => x.toLowerCase() === group.trim().toLowerCase()) ??
      group.trim();
    if (!n || !g) return;

    setLoading(true);
    try {
      await onSubmit({ name: n, group: g });
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={(e) => void handleSubmit(e)}>
        <DialogTitle fontWeight={700}>
          {initialData ? "Edit Skill" : "Add Skill"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ mt: 1 }}>
            <TextField
              label="Skill Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              fullWidth
              placeholder="e.g. React"
            />
            <Autocomplete
              freeSolo
              options={groups}
              inputValue={group}
              onInputChange={(_, v) => setGroup(v)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Group"
                  required
                  fullWidth
                  placeholder="e.g. Frontend"
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
