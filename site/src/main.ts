import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (app) {
  const main = document.createElement("main");
  const title = document.createElement("h1");
  title.textContent = "See three moves ahead in a hard conversation.";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Flip the board";
  button.addEventListener("click", () => {
    main.dataset.side = main.dataset.side === "black" ? "white" : "black";
  });
  main.dataset.side = "white";
  main.append(title, button);
  app.append(main);
}
