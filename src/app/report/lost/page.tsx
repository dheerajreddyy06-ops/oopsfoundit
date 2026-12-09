"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MapPin, Search, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  createReportAndRunMatching,
  listPublicReports,
} from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, ItemReport } from "@/types";

export default function ReportLostPage() {
  const router = useRouter();
  const { user, getCallerSession, refreshNotifications } = useAuth();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [description, setDescription] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationLandmark, setLocationLandmark] = useState("");
  const [eventDate, setEventDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [attributes, setAttributes] = useState<ExtractedAttributes>({
    colors: [],
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: "",
    extractionMode: "manual",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingFound, setExistingFound] = useState<ItemReport[]>([]);

  useEffect(() => {
    let active = true;
    listPublicReports()
      .then((items) => {
        if (!active) return;
        setExistingFound(
          items
            .filter(
              (r) =>
                r.type === "found" &&
                r.status !== "recovered" &&
                r.ownerId !== user?.uid
            )
            .slice(0, 3)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to submit a lost item report.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { createdMatches } = await createReportAndRunMatching(session, {
        type: "lost",
        title,
        category,
        description,
        imageUrl,
        extractedAttributes: attributes,
        eventDate: new Date(eventDate).toISOString(),
        locationArea,
        locationLandmark,
      });

      await refreshNotifications();

      if (createdMatches.length > 0) {
        router.push(`/matches/${createdMatches[0].id}`);
      } else {
        router.push("/dashboard?tab=reports");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit lost report.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to report a lost item
        </h1>
        <p className="text-sm text-[#475569]">
          Sign in with your account or enter the Hackathon Demo Workspace so we can notify you when a match appears.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309]"
        >
          Go to Sign In / Demo Workspace
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#B45309]">
          <Search className="h-3.5 w-3.5" />
          <span>Seeker Casefile Intake</span>
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          Report a Lost Item
        </h1>
        <p className="text-sm text-[#475569]">
          Provide clear details and an optional reference photograph. As soon as you submit, our AI matching engine scans active found reports.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {existingFound.length > 0 && (
        <section className="rounded-xl border border-[#D97706]/30 bg-[#F3EFE6]/70 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#B45309]">
                Quick Check Before Filing
              </span>
              <h2 className="font-serif text-xl font-semibold text-[#0F172A]">
                Already Found in the Community?
              </h2>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:text-[#0F172A]"
            >
              <span>Browse All Found Listings</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {existingFound.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#E7E2D8] bg-white p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <span className="text-[10px] font-mono text-[#B45309]">
                    {item.caseNumber} • {item.category}
                  </span>
                  <p className="font-serif text-sm font-semibold text-[#0F172A] line-clamp-1">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[#475569] inline-flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.locationArea}</span>
                  </p>
                </div>
                <Link
                  href="/explore"
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-[#D97706] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#B45309]"
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>Claim &amp; Verify</span>
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Item Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Black Sony Over-Ear Headphones"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Detailed Description *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the item, accessories, case, wear, or circumstances..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Area / Venue *
              </label>
              <input
                type="text"
                required
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. Central Station"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Specific Landmark *
              </label>
              <input
                type="text"
                required
                value={locationLandmark}
                onChange={(e) => setLocationLandmark(e.target.value)}
                placeholder="e.g. South Escalator Bench"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Date &amp; Time Lost *
              </label>
              <input
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <ImageUploadExtractor
          imageUrl={imageUrl}
          attributes={attributes}
          onImageChange={setImageUrl}
          onAttributesChange={setAttributes}
          onSuggestedCategory={setCategory}
        />

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg border border-[#E7E2D8] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitting
                ? "Submitting & Scanning Matches..."
                : "Submit Lost Report & Scan Matches"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
