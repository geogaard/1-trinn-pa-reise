const response = await fetch("./destinations.json", { cache: "no-store" });
if (!response.ok) throw new Error(`Kunne ikke laste destinations.json: ${response.status}`);
let destinations = await response.json();
let selectedIndex = 0;
let draggedIndex = null;

const list = document.querySelector("#destinationList");
const form = document.querySelector("#destinationForm");
const formTitle = document.querySelector("#formTitle");
const positionLabel = document.querySelector("#positionLabel");
const status = document.querySelector("#status");

function slugify(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ø", "o")
    .replaceAll("æ", "ae")
    .replaceAll("å", "a")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function renderList() {
  list.replaceChildren();
  destinations.forEach((destination, index) => {
    const item = document.createElement("li");
    item.className = `destination-item${index === selectedIndex ? " active" : ""}`;
    item.draggable = true;
    item.innerHTML = `<span>${destination.flag}</span><strong>${index + 1}. ${destination.name}</strong><small>${destination.week}</small>`;
    item.addEventListener("click", () => selectDestination(index));
    item.addEventListener("dragstart", () => {
      draggedIndex = index;
      item.classList.add("dragging");
    });
    item.addEventListener("dragend", () => item.classList.remove("dragging"));
    item.addEventListener("dragover", (event) => event.preventDefault());
    item.addEventListener("drop", (event) => {
      event.preventDefault();
      if (draggedIndex === null || draggedIndex === index) return;
      const [moved] = destinations.splice(draggedIndex, 1);
      destinations.splice(index, 0, moved);
      selectedIndex = index;
      draggedIndex = null;
      render();
      setStatus("Rekkefølgen er endret.");
    });
    list.append(item);
  });
}

function fillForm() {
  const destination = destinations[selectedIndex];
  if (!destination) return;
  for (const [key, value] of Object.entries(destination)) {
    if (form.elements[key]) form.elements[key].value = value;
  }
  positionLabel.textContent = `Stopp ${selectedIndex + 1} av ${destinations.length}`;
  formTitle.textContent = destination.name;
}

function render() {
  renderList();
  fillForm();
}

function selectDestination(index) {
  selectedIndex = index;
  render();
}

function setStatus(message) {
  status.textContent = message;
  setTimeout(() => {
    if (status.textContent === message) status.textContent = "";
  }, 2500);
}

form.addEventListener("input", () => {
  const destination = destinations[selectedIndex];
  const data = new FormData(form);
  for (const [key, value] of data.entries()) {
    destination[key] = key === "lon" || key === "lat" ? Number(value) : value;
  }
  if (!destination.id) destination.id = slugify(destination.name);
  renderList();
  formTitle.textContent = destination.name || "Nytt reisemål";
});

document.querySelector("#addButton").addEventListener("click", () => {
  destinations.push({
    id: `nytt-reisemal-${destinations.length + 1}`,
    name: "Nytt reisemål",
    flag: "📍",
    city: "",
    week: "",
    region: "Europa",
    activity: "",
    quote: "",
    lon: 0,
    lat: 0,
  });
  selectedIndex = destinations.length - 1;
  render();
  setStatus("Nytt reisemål er lagt til.");
});

document.querySelector("#deleteButton").addEventListener("click", () => {
  if (destinations.length === 1) return;
  destinations.splice(selectedIndex, 1);
  selectedIndex = Math.min(selectedIndex, destinations.length - 1);
  render();
  setStatus("Reisemålet er slettet.");
});

document.querySelector("#exportButton").addEventListener("click", () => {
  const blob = new Blob([`${JSON.stringify(destinations, null, 2)}\n`], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "destinations.json";
  link.click();
  URL.revokeObjectURL(link.href);
  setStatus("destinations.json er eksportert.");
});

render();
