async function showSupportCheckout() {
  try {
    const response = await fetch('/api/support', { cache: 'no-store' });
    if (!response.ok) return;

    const { checkoutUrl } = await response.json();
    if (!checkoutUrl) return;

    const checkout = document.getElementById('support-checkout');
    checkout.href = checkoutUrl;
    checkout.hidden = false;
    document.getElementById('support-status').hidden = true;
  } catch {
    // Keep the unavailable message if checkout configuration cannot load.
  }
}

document.getElementById('support-trigger').addEventListener('click', showSupportCheckout);
