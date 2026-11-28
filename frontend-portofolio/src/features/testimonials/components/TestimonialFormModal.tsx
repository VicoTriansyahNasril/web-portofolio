import { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControlLabel,
  Switch,
  Rating,
  Box,
  Typography,
  Avatar,
  Stack,
} from "@mui/material";
import UploadButton from "@/components/ui/UploadButton";
import { Testimonial, TestimonialInput } from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: TestimonialInput) => Promise<void>;
  initialData: Testimonial | null;
}

export default function TestimonialFormModal({
  open,
  onClose,
  onSubmit,
  initialData,
}: Props) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [company, setCompany] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [content, setContent] = useState("");
  const [rating, setRating] = useState<number | null>(5);
  const [isVisible, setIsVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialData?.name || "");
      setRole(initialData?.role || "");
      setCompany(initialData?.company || "");
      setAvatarUrl(initialData?.avatar_url || "");
      setContent(initialData?.content || "");
      setRating(initialData ? initialData.rating : 5);
      setIsVisible(initialData ? initialData.is_visible : true);
    }
  }, [open, initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return; // no double submit
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        role: role.trim(),
        company: company.trim(),
        avatar_url: avatarUrl.trim(),
        content,
        rating: rating || 5,
        is_visible: isVisible,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <DialogTitle>
          {initialData ? "Edit Testimonial" : "Add Testimonial"}
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              required
              label="Name"
              fullWidth
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              label="Role"
              fullWidth
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. CEO, Tech Lead"
            />
            <TextField
              label="Company"
              fullWidth
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Google, Apple"
            />
            <Stack direction="row" spacing={2} alignItems="center">
              <Avatar
                src={avatarUrl || undefined}
                sx={{ width: 48, height: 48 }}
              >
                {name.charAt(0).toUpperCase()}
              </Avatar>
              <TextField
                label="Avatar URL"
                fullWidth
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
              />
              <UploadButton
                label="Upload"
                accept="image/*"
                onUploaded={(url) =>
                  setAvatarUrl(Array.isArray(url) ? url[0] : url)
                }
              />
            </Stack>
            <TextField
              required
              label="Content / Review"
              fullWidth
              multiline
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Box>
              <Typography component="legend">Rating</Typography>
              <Rating
                name="simple-controlled"
                value={rating}
                onChange={(_, newValue) => setRating(newValue)}
              />
            </Box>
            <FormControlLabel
              control={
                <Switch
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                />
              }
              label="Visible to Public"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
