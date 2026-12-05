import { CLOUDINARY_CONFIG } from '../cloudinary-config.js';

/**
 * Generate SHA-1 hash in browser
 */
async function generateSha1(str) {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-1", enc.encode(str));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Upload a file (image or PDF) directly to Cloudinary
 * @param {File} file - The file object from <input type="file">
 * @param {Function} onProgress - Optional callback for upload percentage
 * @returns {Promise<{success: boolean, url?: string, public_id?: string, error?: string}>}
 */
export async function uploadToCloudinary(file, onProgress = null) {
  try {
    if (!file) {
      throw new Error("No file selected for upload.");
    }

    const { cloudName, apiKey, apiSecret, folder, uploadPreset } = CLOUDINARY_CONFIG;

    if (!cloudName) {
      throw new Error("Cloudinary Cloud Name is not configured.");
    }

    const url = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
    const formData = new FormData();
    formData.append("file", file);

    const timestamp = Math.floor(Date.now() / 1000);

    // If apiKey and apiSecret are provided, perform a secure signed upload
    if (apiKey && apiSecret) {
      let paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
      const signature = await generateSha1(paramsToSign);

      formData.append("api_key", apiKey);
      formData.append("timestamp", timestamp);
      formData.append("folder", folder);
      formData.append("signature", signature);
    } else if (uploadPreset) {
      formData.append("upload_preset", uploadPreset);
      if (folder) formData.append("folder", folder);
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);

      if (onProgress) {
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            onProgress(percent);
          }
        });
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve({
              success: true,
              url: response.secure_url,
              public_id: response.public_id,
              format: response.format
            });
          } catch (e) {
            reject(new Error("Failed to parse Cloudinary response."));
          }
        } else {
          try {
            const errResp = JSON.parse(xhr.responseText);
            reject(new Error(errResp.error?.message || `Upload failed with status ${xhr.status}`));
          } catch {
            reject(new Error(`Cloudinary upload failed with status ${xhr.status}`));
          }
        }
      };

      xhr.onerror = () => reject(new Error("Network error during Cloudinary upload."));
      xhr.send(formData);
    });
  } catch (error) {
    console.error("Cloudinary Upload Error:", error);
    return {
      success: false,
      error: error.message
    };
  }
}
