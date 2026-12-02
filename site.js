function showDownload(id, address) {
  if (!address) return false;
  try {
    const url = new URL(address);
    if (url.protocol !== "https:") return false;
    const link = document.getElementById(id);
    link.href = url.href;
    link.hidden = false;
    return true;
  } catch {
    return false;
  }
}

const downloads = window.qimingxingStudio;
const directAvailable = showDownload("download-link", downloads?.downloadUrl);
const baiduAvailable = showDownload("baidu-link", downloads?.baiduUrl);
document.getElementById("download-status").hidden = directAvailable || baiduAvailable;
document.getElementById("baidu-status").hidden = !directAvailable || baiduAvailable;
