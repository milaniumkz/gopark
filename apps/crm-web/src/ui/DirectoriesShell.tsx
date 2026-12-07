import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import "../pages/service-design-v2.css";
import "./directories.css";
export function DirectoriesShell({title,description,children}:{title:string;description:string;children:ReactNode}){
  return <section className="page-stack sto-theme-v2 directories-page"><header className="sto-page-header"><div><p className="sto-breadcrumb">CRM / Справочники</p><h1>{title}</h1><p>{description}</p></div></header><nav className="directory-tabs" aria-label="Разделы справочника"><NavLink end to="/directories">Все справочники</NavLink><NavLink to="/directories/vehicles">Автомобили</NavLink><NavLink to="/directories/contracts">Договор</NavLink><NavLink to="/directories/contract-profiles">Реквизиты</NavLink></nav>{children}</section>;
}
