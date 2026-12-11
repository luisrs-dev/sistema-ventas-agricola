ALTER TABLE products
  ADD COLUMN suggestedPricePerKg DECIMAL(12,2) NULL,
  ADD CONSTRAINT products_suggestedPricePerKg_check CHECK (suggestedPricePerKg > 0);
