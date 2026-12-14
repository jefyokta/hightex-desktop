import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";

type Item = {
  name: string;
  role?: string;
};

export const LayoutTextFlip = ({
  text = "From Jepi Okta Mipa, Thanks to",
  words = [],
  duration = 3000,
}: {
  text?: string;
  words?: Item[];
  duration?: number;
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!words.length) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % words.length);
    }, duration);

    return () => clearInterval(interval);
  }, [words, duration]);

  const current = words[currentIndex];

  return (
    <motion.div
      layout
      transition={{
        layout: {
          duration: 0.6,
          ease: [0.22, 1, 0.36, 1],
        },
      }}
      className="flex flex-col gap-1"
    >
      <span className="text-xs text-muted-foreground">
        {text}
      </span>

      <div className="relative overflow-hidden">
        <AnimatePresence mode="popLayout">
          <motion.div
            key={currentIndex}
            initial={{
              x: -8,
              opacity: 0,
            }}
            animate={{
              x: 0,
              opacity: 1,
            }}
            exit={{
              x: 8,
              opacity: 0,
            }}
            transition={{
              type: "spring",
              stiffness: 140,
              damping: 20,
            }}
            className="flex flex-wrap items-center gap-x-1"
          >
            {current.role && (
              <span className="text-xs text-muted-foreground">
                {current.role},
              </span>
            )}
            <span className="text-xs font-medium text-foreground">
              {" "}
              {current.name}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
};
