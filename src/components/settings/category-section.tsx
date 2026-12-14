import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/utils/lang";

export function CategorySection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.categories.title")}</CardTitle>
        <CardDescription>{t("category_page.description")}</CardDescription>
        <CardAction>
          <Button asChild variant="secondary" size="sm" className="rounded-full">
            <Link to="/dashboard/categories">
              {t("category_page.open")}
              <ArrowUpRight />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
    </Card>
  );
}
