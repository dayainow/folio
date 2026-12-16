import { createRoot } from "react-dom/client";
import "./preview.css";
import Projects from "../src/app/projects/page";

createRoot(document.getElementById("app")!).render(<Projects />);
