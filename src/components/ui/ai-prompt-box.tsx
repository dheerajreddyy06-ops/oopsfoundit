"use client";

import React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, ImagePlus, Square, X } from "lucide-react";
import { motion } from "framer-motion";

const MAX_TEXTAREA_HEIGHT = 240;
const MAX_LOCAL_PREVIEW_BYTES = 10 * 1024 * 1024;

function cn(...classes: (string | undefined | null | false)[]) {
  return classes.filter(Boolean).join(" ");
}

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Content
    ref={ref}
    sideOffset={sideOffset}
    className={cn(
      "z-50 overflow-hidden rounded-md border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3 py-1.5 text-sm text-[var(--ofi-ink)] shadow-md",
      className
    )}
    {...props}
  />
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

const ImageViewDialog: React.FC<{ imageUrl: string | null; onClose: () => void }> = ({
  imageUrl,
  onClose,
}) => {
  if (!imageUrl) return null;
  return (
    <DialogPrimitive.Root open={!!imageUrl} onOpenChange={onClose}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed left-[50%] top-[50%] z-50 grid w-full max-w-[90vw] md:max-w-[800px] translate-x-[-50%] translate-y-[-50%] border-none bg-transparent p-0 shadow-none rounded-2xl">
          <DialogPrimitive.Title className="sr-only">
            Image Preview
          </DialogPrimitive.Title>
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="relative bg-[var(--ofi-surface)] rounded-2xl overflow-hidden shadow-2xl"
          >
            <img
              src={imageUrl}
              alt="Full preview"
              className="w-full max-h-[80vh] object-contain rounded-2xl"
            />
          </motion.div>
          <DialogPrimitive.Close
            aria-label="Close image preview"
            className="absolute right-4 top-4 z-10 rounded-full bg-[var(--ofi-oat-low)] p-2 hover:bg-[var(--ofi-oat)] transition-all cursor-pointer"
          >
            <X className="h-5 w-5 text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export interface PromptInputBoxProps {
  onSend?: (message: string, files?: File[]) => void;
  isLoading?: boolean;
  placeholder?: string;
  className?: string;
  allowImageUpload?: boolean;
}

export const PromptInputBox = React.forwardRef<HTMLDivElement, PromptInputBoxProps>(
  (
    {
      onSend = () => {},
      isLoading = false,
      placeholder = "Type your message here...",
      className,
      allowImageUpload = true,
    },
    ref
  ) => {
    const [input, setInput] = React.useState("");
    const [files, setFiles] = React.useState<File[]>([]);
    const [filePreviews, setFilePreviews] = React.useState<Record<string, string>>({});
    const [selectedImage, setSelectedImage] = React.useState<string | null>(null);
    const uploadInputRef = React.useRef<HTMLInputElement>(null);
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);
    const latestInputRef = React.useRef(input);

    React.useEffect(() => {
      latestInputRef.current = input;
    }, [input]);

    React.useEffect(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.style.height = "auto";
      node.style.height = `${Math.min(node.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
    }, [input]);

    const isImageFile = (file: File) => file.type.startsWith("image/");

    const stagePreviewFile = React.useCallback((file: File) => {
      if (!isImageFile(file) || file.size > MAX_LOCAL_PREVIEW_BYTES) return;
      setFiles([file]);
      const reader = new FileReader();
      reader.onload = (e) =>
        setFilePreviews({ [file.name]: e.target?.result as string });
      reader.readAsDataURL(file);
    }, []);

    const uploadImmediately = React.useCallback(
      (file: File) => {
        if (!allowImageUpload || isLoading) return;
        if (!isImageFile(file) || file.size > MAX_LOCAL_PREVIEW_BYTES) return;
        const text = latestInputRef.current.trim();
        onSend(text, [file]);
        setInput("");
        setFiles([]);
        setFilePreviews({});
      },
      [allowImageUpload, isLoading, onSend]
    );

    const handleDrop = React.useCallback(
      (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!allowImageUpload) return;
        const imageFile = Array.from(e.dataTransfer.files).find(isImageFile);
        if (imageFile) uploadImmediately(imageFile);
      },
      [allowImageUpload, uploadImmediately]
    );

    const handlePaste = React.useCallback(
      (e: ClipboardEvent) => {
        if (!allowImageUpload) return;
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.includes("image")) {
            const file = items[i].getAsFile();
            if (file) {
              e.preventDefault();
              stagePreviewFile(file);
              break;
            }
          }
        }
      },
      [allowImageUpload, stagePreviewFile]
    );

    React.useEffect(() => {
      document.addEventListener("paste", handlePaste);
      return () => document.removeEventListener("paste", handlePaste);
    }, [handlePaste]);

    const handleSubmit = () => {
      if (isLoading) return;
      if (input.trim() || files.length > 0) {
        onSend(input.trim(), files);
        setInput("");
        setFiles([]);
        setFilePreviews({});
      }
    };

    const hasContent = input.trim() !== "" || files.length > 0;

    return (
      <TooltipPrimitive.Provider>
        <div
          ref={ref}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={handleDrop}
          className={cn(
            "w-full rounded-2xl border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-2.5 shadow-sm focus-within:border-[var(--ofi-primary)]",
            className
          )}
        >
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {files.map((file) =>
                file.type.startsWith("image/") && filePreviews[file.name] ? (
                  <div
                    key={file.name}
                    className="relative w-16 h-16 rounded-xl overflow-hidden cursor-pointer"
                    onClick={() => setSelectedImage(filePreviews[file.name])}
                  >
                    <img
                      src={filePreviews[file.name]}
                      alt={file.name}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove attached image"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFilePreviews({});
                        setFiles([]);
                      }}
                      className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 cursor-pointer"
                    >
                      <X className="h-3 w-3 text-white" aria-hidden="true" />
                    </button>
                  </div>
                ) : null
              )}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            disabled={isLoading}
            placeholder={placeholder}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            className="ai-prompt-textarea flex w-full rounded-md border-none bg-transparent px-3 py-2.5 text-base text-[var(--ofi-ink)] placeholder:text-[var(--ofi-stone)] focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50 min-h-[44px] resize-none"
          />

          <div className="flex items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-2">
              {allowImageUpload && (
                <TooltipPrimitive.Root>
                  <TooltipPrimitive.Trigger asChild disabled={isLoading}>
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      disabled={isLoading}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] px-3 text-xs font-medium text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat)] cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Upload photo</span>
                      <input
                        ref={uploadInputRef}
                        type="file"
                        aria-label="Upload image to chat"
                        className="hidden"
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = "";
                          if (picked) uploadImmediately(picked);
                        }}
                        accept="image/*"
                      />
                    </button>
                  </TooltipPrimitive.Trigger>
                  <TooltipContent side="top">
                    Select a photo to send and analyze right away
                  </TooltipContent>
                </TooltipPrimitive.Root>
              )}
            </div>

            <TooltipPrimitive.Root>
              <TooltipPrimitive.Trigger asChild>
                <button
                  type="button"
                  aria-label={isLoading ? "Sending message" : "Enter to send message"}
                  onClick={handleSubmit}
                  disabled={!hasContent || isLoading}
                  className={cn(
                    "inline-flex items-center justify-center h-8 rounded-full px-3 gap-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none disabled:pointer-events-none disabled:opacity-70",
                    hasContent || isLoading
                      ? "bg-[var(--ofi-primary)] hover:bg-[var(--ofi-primary-hover)] text-white border border-transparent"
                      : "bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] text-[var(--ofi-stone)]"
                  )}
                >
                  {isLoading ? (
                    <>
                      <Square className="h-3 w-3 fill-current animate-pulse" aria-hidden="true" />
                      <span>Sending</span>
                    </>
                  ) : (
                    <>
                      <span>Enter</span>
                      <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </TooltipPrimitive.Trigger>
              <TooltipContent side="top">Enter to send message</TooltipContent>
            </TooltipPrimitive.Root>
          </div>
        </div>

        <ImageViewDialog
          imageUrl={selectedImage}
          onClose={() => setSelectedImage(null)}
        />
      </TooltipPrimitive.Provider>
    );
  }
);
PromptInputBox.displayName = "PromptInputBox";