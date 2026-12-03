/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    language?: import('./lib/i18n').Language;
    content?: import('./lib/portal/types').PromotionContent;
    preview?: boolean;
  }
}
