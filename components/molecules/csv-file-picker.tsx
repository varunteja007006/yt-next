import { Upload, X } from "lucide-react";
import { TooltipHint } from "@/components/atoms/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadList,
} from "@/components/ui/file-upload";

type CsvFilePickerProps = {
  files: File[];
  disabled: boolean;
  onFilesChange: (files: File[]) => void;
  onFileReject: (file: File, message: string) => void;
};

export function CsvFilePicker({
  files,
  disabled,
  onFilesChange,
  onFileReject,
}: CsvFilePickerProps) {
  return (
    <FileUpload
      label="Library CSV files"
      accept=".csv,text/csv"
      multiple
      maxFiles={50}
      disabled={disabled}
      value={files}
      onValueChange={onFilesChange}
      onFileReject={onFileReject}
      onFileValidate={(file) =>
        file.name.toLowerCase().endsWith(".csv") ? null : "Choose a CSV file"
      }
    >
      <FileUploadDropzone
        aria-label="Choose or drop CSV files"
        aria-describedby="library-upload-help"
        className="min-h-10 cursor-pointer flex-row justify-start gap-2 border border-input bg-muted/60 px-3 py-2.5 text-xs font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-disabled:opacity-50"
      >
        <Upload aria-hidden="true" className="size-3.5 shrink-0" />
        Choose or drop CSV files
      </FileUploadDropzone>
      <FileUploadList
        aria-label="Selected CSV files"
        className="max-h-32 overflow-auto"
      >
        {files.map((file) => (
          <FileUploadItem
            key={`${file.name}:${file.size}:${file.lastModified}`}
            value={file}
            className="min-w-0 gap-2 bg-card px-2 py-1"
          >
            <FileUploadItemMetadata />
            <TooltipHint content={`Remove ${file.name}`}>
              <FileUploadItemDelete
                render={
                  <Button variant="ghost" size="icon-xs" disabled={disabled} />
                }
                aria-label={`Remove ${file.name}`}
              >
                <X aria-hidden="true" className="size-3" />
              </FileUploadItemDelete>
            </TooltipHint>
          </FileUploadItem>
        ))}
      </FileUploadList>
    </FileUpload>
  );
}
