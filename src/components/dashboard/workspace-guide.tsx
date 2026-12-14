import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GuidePlanTour } from "./guide-plan-tour";

export const WorkspaceGuide = ({ guide }: { guide: GuideController }) => {
  const { pathname, search, hash } = useLocation();
  const location = pathname + search + hash;
  const navigate = useNavigate();
  const origin = useRef<string>();
  const { activeGuide, phase, index } = guide;
  const touring = phase === "tour";
  const destination = activeGuide?.steps[index]?.route;
  useEffect(() => {
    if (!touring) {
      const previous = origin.current;
      origin.current = undefined;
      if (previous && location !== previous)
        navigate(previous, { replace: true });
      return;
    }
    origin.current ??= location;
    if (destination && pathname !== destination)
      navigate(destination, { replace: true });
  }, [touring, pathname, destination, location, navigate]);
  return <GuidePlanTour guide={guide} />;
};
