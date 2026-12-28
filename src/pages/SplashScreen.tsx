import { useEffect, useState } from "react";
import { getImagePath } from "@/utils/imagePaths";
import { getFestivalYear } from "@/utils/festival";

interface SplashScreenProps {
  onComplete: () => void;
}

const SplashScreen = ({ onComplete }: SplashScreenProps) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const animationDuration = 2000;
    const timer = setTimeout(() => {
      setExiting(true);
      setTimeout(() => {
        onComplete();
      }, 300);
    }, animationDuration);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-blue-50 to-blue-100 z-50 transition-opacity duration-300 ${
        exiting ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center animate-fade-in">
        <h1 className="text-2xl font-bold text-[#4a5d94] mb-2">
          1 Hall 1 Artiste {getFestivalYear()}
        </h1>
        <img
          src={getImagePath("/Logo.webp")}
          alt="Collectif Feydeau Logo"
          width={192}
          height={192}
          loading="eager"
          decoding="sync"
          {...({ fetchpriority: "high" } as Record<string, string>)}
          className="w-48 h-48 object-contain mb-6"
        />
        <h2 className="text-xl font-semibold text-[#4a5d94] mb-3">
          Collectif Feydeau
        </h2>
        <p className="text-sm text-gray-600 text-center max-w-xs px-4">
          "Découvrez le patrimoine historique de l'Île Feydeau"
        </p>
      </div>
    </div>
  );
};

export default SplashScreen;
