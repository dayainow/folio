import { createRoot } from "react-dom/client";
import "./preview.css";
import { PreviewLanguage } from "./browser";
import Projects from "../src/app/projects/page";

createRoot(document.getElementById("app")!).render(<PreviewLanguage><Projects /></PreviewLanguage>);
