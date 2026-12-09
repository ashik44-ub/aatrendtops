"use client";

import { Editor } from "@tinymce/tinymce-react";
import "tinymce/tinymce";
import "tinymce/themes/silver";
import "tinymce/icons/default";
import "tinymce/models/dom";
import "tinymce/plugins/link";
import "tinymce/plugins/image";
import "tinymce/plugins/lists";
import "tinymce/plugins/table";
import "tinymce/plugins/wordcount";
import "tinymce/plugins/fullscreen";
import "tinymce/plugins/code";
// NOTE: the oxide skin CSS is NOT imported here any more. The bundled
// import shipped as a /_next/static/... chunk that Vercel served with an
// empty MIME type, so the browser refused to apply it (strict MIME
// checking) and the toolbar never rendered. The skin now lives in
// public/tinymce/skins/ui/oxide/ and is loaded via skin_url below, so it
// is served as a plain .css file with the correct MIME type.

/**
 * Rich text editor (TinyMCE, self-hosted — no account or API key) for the
 * product Description: paragraph/headings, bold/italic, lists, quote,
 * alignment, links, images, tables, fullscreen, and a live word count in
 * the status bar. Loaded with ssr:false (see ProductForm) because TinyMCE
 * needs the browser. Images picked or pasted in the editor upload to
 * Cloudinary through the store's own /api/upload-image and are inserted
 * by URL — same API as the product photo uploader.
 */
export default function RichTextEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (html: string) => void;
}) {
  return (
    <Editor
      value={value}
      onEditorChange={(content) => onChange(content)}
      // TinyMCE 8 DISABLES the editor unless a license key is given.
      // 'gpl' agrees to the open-source (GPLv2+) terms for self-hosted
      // use — without it the toolbar never renders and typing does
      // nothing (seen live on aatrend-shop, Dec 6 console screenshot).
      // The wrapper wants this as a prop, not inside init.
      licenseKey="gpl"
      init={{
        height: 400,
        menubar: false,
        statusbar: true,
        branding: false,
        promotion: false,
        // Skin served from public/ so Vercel sends it as a plain .css
        // file with the right MIME type (see the note on the removed
        // skin.css import above).
        skin_url: "/tinymce/skins/ui/oxide",
        // Editor canvas styling: the file lives in public/tinymce/ (copied
        // from the tinymce package) so it ships in the zip.
        content_css: "/tinymce/content.css",
        content_style:
          "body { font-family: inherit; font-size: 15px; line-height: 1.6; }",
        plugins: ["link", "image", "lists", "table", "wordcount", "fullscreen", "code"],
        toolbar:
          "blocks | bold italic | bullist numlist | blockquote | alignleft aligncenter alignright | link image table | code fullscreen",
        automatic_uploads: true,
        images_upload_handler: async (blobInfo) => {
          const dataUrl = `data:${blobInfo.blob().type};base64,${blobInfo.base64()}`;
          const res = await fetch("/api/upload-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: dataUrl }),
          });
          const d = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
          if (!res.ok || !d.url) throw new Error(d.error ?? "Image upload failed.");
          return d.url;
        },
      }}
    />
  );
}
