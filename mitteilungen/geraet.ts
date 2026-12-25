/** Die Anmeldung dieses Browsers beim Dienst von Apple, Google und Co. Nur im Browser aufrufen. */
export const currentSubscription = async () => (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()) ?? null;
