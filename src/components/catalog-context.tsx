"use client";
import { createContext,useContext } from "react";
import type { Tool } from "@/lib/catalog";
export const CatalogContext = createContext<Tool[]>([]);
export const useCatalog = () => useContext(CatalogContext);
