import { ChangeEvent } from "react";
import WorldPicker from "@/features/ascend/components/WorldPicker";

interface SettingsSectionProps {
  formData: {
    is_featured: boolean;
    status: string;
    world?: string;
    title?: string;
    summary?: string;
    tech_stack?: string;
  };
  onStatusChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onFeaturedChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onWorldChange: (world: string) => void;
}

export default function SettingsSection({
  formData,
  onStatusChange,
  onFeaturedChange,
  onWorldChange,
}: SettingsSectionProps) {
  return (
    <section className="space-y-6">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">
        Settings
      </h3>
      <div className="flex flex-wrap gap-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700">
        <label className="flex items-center cursor-pointer select-none">
          <input
            name="is_featured"
            type="checkbox"
            checked={formData.is_featured}
            onChange={onFeaturedChange}
            className="w-5 h-5 text-primary-600 rounded focus:ring-primary-500"
          />
          <span className="ml-3 text-sm font-medium text-gray-700 dark:text-gray-300">
            Featured Project
          </span>
        </label>

        <div className="flex items-center gap-4 border-l border-gray-300 dark:border-gray-600 pl-6">
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            Status:
          </span>
          {(["draft", "published"] as const).map((v) => (
            <label
              key={v}
              className="flex items-center cursor-pointer select-none"
            >
              <input
                type="radio"
                name="status"
                value={v}
                checked={formData.status === v}
                onChange={onStatusChange}
                className="w-4 h-4 text-primary-600 focus:ring-primary-500"
              />
              <span className="ml-2 text-sm text-gray-700 dark:text-gray-300 capitalize">
                {v}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
          Planet di situs publik
        </h4>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-3">
          Setiap project tampil sebagai satu dunia 3D di tata surya. Pilih yang
          paling menggambarkan produknya, atau biarkan otomatis.
        </p>
        <WorldPicker
          value={formData.world || ""}
          onChange={onWorldChange}
          hintText={`${formData.title || ""} ${formData.summary || ""} ${formData.tech_stack || ""}`}
        />
      </div>
    </section>
  );
}
