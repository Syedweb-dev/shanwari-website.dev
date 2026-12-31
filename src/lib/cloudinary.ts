export async function compressToWebP(
  file: File,
  maxWidth = 1200
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas not supported"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Compression failed"));
        },
        "image/webp",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Invalid image file"));
    };
    img.src = url;
  });
}

interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  folder: string;
  timestamp: number;
  signature: string;
}

async function requestSignedParams(): Promise<SignedUploadParams | null> {
  if (typeof window === "undefined") return null;
  const staffToken = localStorage.getItem("shinwari_staff_token") || "";
  if (!staffToken) return null;

  try {
    const res = await fetch("/api/cloudinary-sign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Staff-Token": staffToken,
      },
    });
    if (res.ok) {
      const json = (await res.json()) as SignedUploadParams & { ok?: boolean };
      if (json.ok && json.signature && json.apiKey) {
        return json;
      }
    }
  } catch {
    // Graceful transition if CLOUDINARY_API_SECRET isn't configured yet
  }
  return null;
}

export async function uploadToCloudinary(file: File): Promise<string> {
  const webpBlob = await compressToWebP(file);
  const signed = await requestSignedParams();

  if (signed) {
    const formData = new FormData();
    formData.append("file", webpBlob, `${Date.now()}.webp`);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
      { method: "POST", body: formData }
    );
    if (!res.ok) {
      throw new Error("Signed image upload failed.");
    }
    const data = await res.json();
    return data.secure_url as string;
  }

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const preset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !preset) {
    throw new Error("Cloudinary upload is not configured.");
  }

  const formData = new FormData();
  formData.append("file", webpBlob, `${Date.now()}.webp`);
  formData.append("upload_preset", preset);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    { method: "POST", body: formData }
  );
  if (!res.ok) {
    throw new Error("Image upload failed. Configure signed upload keys to continue.");
  }
  const data = await res.json();
  return data.secure_url as string;
}

export async function uploadVideoToCloudinary(file: File): Promise<string> {
  const signed = await requestSignedParams();

  if (signed) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/video/upload`,
      { method: "POST", body: formData }
    );
    if (!res.ok) {
      throw new Error("Signed video upload failed.");
    }
    const data = await res.json();
    return data.secure_url as string;
  }

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const preset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !preset) {
    throw new Error("Cloudinary video upload is not configured.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", preset);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
    { method: "POST", body: formData }
  );
  if (!res.ok) {
    throw new Error("Video upload failed. Configure signed upload keys to continue.");
  }
  const data = await res.json();
  return data.secure_url as string;
}
