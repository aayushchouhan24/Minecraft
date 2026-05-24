import { Router, Request, Response } from 'express';
import { searchMinecraftResources, SearchFilters, Provider, ResourceType, Loader, Side, SortBy } from '../services/minecraft-search.js';

const router = Router();

router.get('/minecraft', async (req: Request, res: Response, next) => {
  try {
    const { 
      query, 
      providers, 
      types, 
      loaders, 
      minecraftVersions, 
      side, 
      categories,
      verifiedOnly,
      featuredOnly,
      minDownloads,
      sortBy,
      limit,
      offset
    } = req.query;

    const filters: SearchFilters = {};

    if (query) {filters.query = String(query);}
    if (providers) {filters.providers = String(providers).split(',') as Provider[];}
    if (types) {filters.types = String(types).split(',') as ResourceType[];}
    if (loaders) {filters.loaders = String(loaders).split(',') as Loader[];}
    if (minecraftVersions) {filters.minecraftVersions = String(minecraftVersions).split(',');}
    if (side) {filters.side = String(side).split(',') as Side[];}
    if (categories) {filters.categories = String(categories).split(',');}
    if (verifiedOnly === 'true') {filters.verifiedOnly = true;}
    if (featuredOnly === 'true') {filters.featuredOnly = true;}
    if (minDownloads) {filters.minDownloads = parseInt(String(minDownloads), 10);}
    if (sortBy) {filters.sortBy = String(sortBy) as SortBy;}
    if (limit) {filters.limit = parseInt(String(limit), 10);}
    if (offset) {filters.offset = parseInt(String(offset), 10);}

    const result = await searchMinecraftResources(filters);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
