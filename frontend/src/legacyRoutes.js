// Remove only keys used by previous releases, including the original e-mail field.
export function clearLegacyStorage() {
  for (const store of ['localStorage', 'sessionStorage']) {
    try {
      const storage = window[store];
      for (const key of ['accessToken', 'refreshToken', 'userName', 'userSid', 'userRole', 'userEmail']) {
        storage.removeItem(key);
      }
    } catch {
      // Storage may be blocked by browser privacy settings. Search works without it.
    }
  }
}

// Allow only public pages when upgrading bookmarks from HashRouter.
export function migrateLegacyHashRoute() {
  const { hash } = window.location;
  if (!/^#\/(?:search|catalog|info|about|board|notice\/[1-9]\d*)\/?(?:\?|$)/.test(hash)) return;
  window.history.replaceState(window.history.state, '', hash.slice(1));
}
