const basketItems = [
  { id: 1, name: "Sourdough loaf", detail: "Juniper Street Bakery", price: 6.5, quantity: 2, completed: false },
  { id: 2, name: "Early grey tea", detail: "North Loop Tea Co.", price: 8, quantity: 1, completed: false },
  { id: 3, name: "Garden tomatoes", detail: "Miller Family Farm", price: 4.25, quantity: 1, completed: true }
];
const MULTI_BUY_DISCOUNT = 0.1;
const FREE_DELIVERY_AT = 25;
let hideCompleted = false;

function linePrice(item) {
  const price = item.price * item.quantity;
  return item.quantity >= 2 ? price * (1 - MULTI_BUY_DISCOUNT) : price;
}

function renderDelivery() {
  const spent = basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const remaining = FREE_DELIVERY_AT - spent;
  document.querySelector("#delivery-hint").textContent = remaining > 0
    ? `Add $${remaining.toFixed(2)} for free delivery`
    : "Free delivery unlocked";
}

function renderBasket() {
  const visibleItems = basketItems.filter((item) => !hideCompleted || !item.completed);
  document.querySelector("#items").innerHTML = visibleItems.map((item) => `
    <article class="item ${item.completed ? "completed" : ""}">
      <button class="check" type="button" aria-label="${item.completed ? "Mark incomplete" : "Mark complete"}: ${item.name}" data-id="${item.id}">${item.completed ? "✓" : ""}</button>
      <div class="item-copy"><strong>${item.name}</strong><small>${item.detail}</small></div>
      <span class="quantity">× ${item.quantity}</span>
      <strong class="price">$${linePrice(item).toFixed(2)}</strong>
    </article>`).join("");
  document.querySelector("#cart-count").textContent = basketItems
    .filter((item) => !item.completed)
    .reduce((count, item) => count + item.quantity, 0);
  const total = basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  document.querySelector("#cart-total").textContent = `$${total.toFixed(2)}`;
  renderDelivery();
}

document.querySelector("#hide-completed").addEventListener("click", (event) => {
  hideCompleted = !hideCompleted;
  event.currentTarget.setAttribute("aria-pressed", String(hideCompleted));
  event.currentTarget.classList.toggle("active", hideCompleted);
  renderBasket();
  const filterSnapshot = hideCompleted;
  window.setTimeout(() => {
    if (filterSnapshot) {
      document.querySelectorAll("#items .completed").forEach((row) => row.remove());
    }
  }, 1500);
});

document.querySelector("#items").addEventListener("click", (event) => {
  const button = event.target.closest(".check");
  if (!button) return;
  const item = basketItems.find((candidate) => candidate.id === Number(button.dataset.id));
  item.completed = !item.completed;
  renderBasket();
});

renderBasket();
