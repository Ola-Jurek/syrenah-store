"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/LanguageContext";

type HeroImage = {
  id: string;
  imageUrl: string;
  mediaType?: string;
  viewport?: string;
  order: number;
};

type HeroSettings = {
  id: string;
  titlePl: string;
  titleEn: string | null;
  subtitlePl: string | null;
  subtitleEn: string | null;
  buttonTextPl: string;
  buttonTextEn: string | null;
  link: string;
  images: HeroImage[];
} | null;

type Props = {
  heroSettings: HeroSettings;
};

function pickMedia(images: HeroImage[], viewport: "mobile" | "desktop") {
  const own = images.filter((image) => (image.viewport ?? "mobile") === viewport);
  if (own.length > 0) return own;
  const other = viewport === "desktop" ? "mobile" : "desktop";
  return images.filter((image) => (image.viewport ?? "mobile") === other);
}

function HeroMedia({ items }: { items: HeroImage[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const videos = items.filter((item) => item.mediaType === "video");
  const images = videos.length > 0 ? [] : items;
  const active = videos.length > 0 ? videos : images;
  const hasMultipleImages = images.length > 1;
  const current = active[currentIndex];

  useEffect(() => {
    if (videos.length > 0 || images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % images.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [videos.length, images.length]);

  if (!current) return null;

  // Tylko aktualny slajd — niewidoczne wcześniej też szły do przeglądarki
  // i generowały egress ze Storage.
  return (
    <div
      key={current.id}
      className="absolute inset-0 h-full w-full animate-in fade-in duration-700"
    >
      <div
        className={`relative h-full w-full ${
          hasMultipleImages ? "animate-ken-burns" : ""
        }`}
      >
        {current.mediaType === "video" ? (
          <video
            src={current.imageUrl}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            muted
            loop={videos.length === 1}
            playsInline
            onEnded={() => {
              if (videos.length > 1) {
                setCurrentIndex((prev) => (prev + 1) % videos.length);
              }
            }}
          />
        ) : (
          <Image
            src={current.imageUrl}
            alt=""
            fill
            className="object-cover"
            priority
            sizes="100vw"
            placeholder="blur"
            blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI0VERTNERiIvPjwvc3ZnPg=="
          />
        )}
      </div>
    </div>
  );
}

export function HeroSection({ heroSettings }: Props) {
  const { locale } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  const title =
    locale === "en" && heroSettings?.titleEn?.trim()
      ? heroSettings.titleEn
      : heroSettings?.titlePl ?? "";
  const subtitle =
    locale === "en" && heroSettings?.subtitleEn?.trim()
      ? heroSettings.subtitleEn
      : heroSettings?.subtitlePl ?? null;
  const buttonText =
    locale === "en" && heroSettings?.buttonTextEn?.trim()
      ? heroSettings.buttonTextEn
      : heroSettings?.buttonTextPl ?? "";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (!heroSettings || heroSettings.images.length === 0) {
    return (
      <section className="relative mt-16 h-[calc(100svh-64px)] w-full overflow-hidden bg-[#EDE3DF] md:mt-0 md:h-[calc(100vh-64px)]">
        {/* Background Logo - fills entire div */}
        <div className="absolute inset-0 w-full h-full">
          <Image
            src="/logo.png"
            alt="Syrenah"
            fill
            className="object-contain opacity-20"
            sizes="100vw"
          />
        </div>

        {/* Content - Always visible, centered */}
        <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6">
          <div
            className={`transition-all duration-[1200ms] ease-out ${
              mounted
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-5"
            }`}
          >
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-playfair italic text-black/90 mb-4 drop-shadow-[0_2px_8px_rgba(0,0,0,0.15)]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-lg md:text-xl text-black/80 mb-8 font-serif drop-shadow-[0_2px_4px_rgba(0,0,0,0.1)]">
                {subtitle}
              </p>
            )}
            {heroSettings && (
              <Link
                href={heroSettings.link}
                className="inline-block border border-black/30 bg-black/5 backdrop-blur-sm px-8 py-3 text-sm uppercase tracking-widest text-black/80 hover:bg-black hover:text-white transition-all duration-300"
              >
                {buttonText}
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  const mobileMedia = pickMedia(heroSettings.images, "mobile");
  const desktopMedia = pickMedia(heroSettings.images, "desktop");
  // Tylko jeden viewport naraz — CSS hide i tak pobierało oba zestawy zdjęć
  const viewportMedia = isDesktop ? desktopMedia : mobileMedia;

  return (
    <section className="relative mt-16 h-[calc(100svh-64px)] w-full overflow-hidden md:mt-0 md:h-[calc(100vh-64px)]">
      <div className="absolute inset-0">
        <HeroMedia items={viewportMedia} />
      </div>

      {/* Gradient Overlay for text readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-black/20 to-transparent z-10" />

      {/* Content - Always visible, centered */}
      <div className="relative z-20 h-full flex flex-col items-center justify-center text-center px-6">
        <div
          className={`transition-all duration-[1200ms] ease-out ${
            mounted
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-5"
          }`}
        >
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-playfair italic text-white mb-4 drop-shadow-lg">
            {title}
          </h1>
          {subtitle && (
            <p className="text-lg md:text-xl text-white/90 mb-8 font-serif drop-shadow-md">
              {subtitle}
            </p>
          )}
          <Link
            href={heroSettings.link}
            className="inline-block border border-white/80 bg-white/10 backdrop-blur-sm px-8 py-3 text-sm uppercase tracking-widest text-white hover:bg-white hover:text-black transition-all duration-300"
          >
            {buttonText}
          </Link>
        </div>
      </div>
    </section>
  );
}
