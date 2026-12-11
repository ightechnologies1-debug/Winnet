import type { AppRole } from '@/lib/types';

export type FieldType =
  | 'text' | 'textarea' | 'markdown' | 'number' | 'money' | 'boolean' | 'select' | 'datetime'
  | 'image' | 'json' | 'tags' | 'relation' | 'relation-multi' | 'slug';

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: [string, string][];
  relation?: { table: string; label: string; filter?: [string, string] };
  help?: string;
  placeholder?: string;
  full?: boolean;             // span both columns
  createOnly?: boolean;       // cannot change after creation
  default?: string | number | boolean;
}

export interface ResourceDef {
  key: string;
  table: string;
  pk?: string;
  label: string;
  singular: string;
  group: 'Play' | 'Money' | 'Content' | 'Engagement';
  roles: AppRole[];
  list: { name: string; label: string; type?: 'boolean' | 'money' | 'datetime' | 'status' | 'image' }[];
  search?: string[];
  order: [string, boolean];
  fields: FieldDef[];
  canCreate?: boolean;
  canDelete?: boolean;
  readOnly?: boolean;
  description?: string;
  exportKey?: string;
}

const CURRENCIES: [string, string][] = [['ETB', 'ETB (Birr)'], ['USD', 'USD'], ['EUR', 'EUR'], ['GBP', 'GBP'], ['KES', 'KES'], ['NGN', 'NGN'], ['ZAR', 'ZAR'], ['AED', 'AED'], ['GHS', 'GHS']];
const seo: FieldDef = { name: 'seo', label: 'SEO (JSON: title, description)', type: 'json', full: true, help: '{"title": "…", "description": "…"}' };

export const RESOURCES: ResourceDef[] = [
  {
    key: 'lotteries', table: 'lotteries', label: 'Lotteries', singular: 'lottery', group: 'Play', roles: ['lottery_manager'],
    description: 'Create unlimited lotteries. Publishing with a future draw date schedules the draw automatically. Game rules lock once tickets are sold.',
    list: [{ name: 'image_url', label: '', type: 'image' }, { name: 'title', label: 'Title' }, { name: 'status', label: 'Status', type: 'status' }, { name: 'ticket_price', label: 'Ticket', type: 'money' }, { name: 'tickets_sold', label: 'Sold' }, { name: 'next_draw_at', label: 'Next draw', type: 'datetime' }],
    search: ['title', 'slug'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'slug', required: true, help: 'Lowercase letters, numbers and dashes.' },
      { name: 'subtitle', label: 'Subtitle', type: 'text', full: true },
      { name: 'description', label: 'Prize description', type: 'markdown', full: true },
      { name: 'category_id', label: 'Category', type: 'relation', relation: { table: 'lottery_categories', label: 'name' } },
      { name: 'prize_id', label: 'Prize', type: 'relation', relation: { table: 'prizes', label: 'name' } },
      { name: 'image_url', label: 'Image', type: 'image', full: true },
      { name: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['published', 'Published'], ['closed', 'Closed'], ['drawn', 'Drawn'], ['archived', 'Archived']], default: 'draft' },
      { name: 'mode', label: 'Game type', type: 'select', options: [['pick', 'Pick numbers'], ['raffle', 'Raffle (one ticket per number)']], default: 'pick', help: 'Raffle: pick count 1 and max tickets equal to the number range.' },
      { name: 'number_min', label: 'Lowest number', type: 'number', default: 1 },
      { name: 'number_max', label: 'Highest number', type: 'number', default: 49 },
      { name: 'pick_count', label: 'Numbers to pick', type: 'number', default: 6 },
      { name: 'ticket_price', label: 'Ticket price', type: 'money', default: 1 },
      { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, default: 'ETB' },
      { name: 'max_tickets', label: 'Maximum tickets (blank = unlimited)', type: 'number' },
      { name: 'max_tickets_per_user', label: 'Max tickets per player', type: 'number' },
      { name: 'number_of_winners', label: 'Number of winners (raffle)', type: 'number', default: 1 },
      { name: 'draw_frequency', label: 'Draw frequency', type: 'select', options: [['once', 'One-off'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['holiday', 'Holiday'], ['special', 'Special']], default: 'once' },
      { name: 'next_draw_at', label: 'Draw date (UTC)', type: 'datetime' },
      { name: 'sales_open_at', label: 'Sales open (UTC)', type: 'datetime' },
      { name: 'sales_close_at', label: 'Sales close (UTC)', type: 'datetime' },
      { name: 'prize_structure', label: 'Prize structure (JSON)', type: 'json', full: true, default: '[]', help: '[{"tier":1,"matches":6,"label":"Jackpot","share_pct":100},{"tier":2,"matches":5,"label":"Match 5","prize_amount":5000}]' },
      { name: 'is_featured', label: 'Featured on homepage', type: 'boolean' },
      { name: 'is_mega', label: 'Mega Jackpot', type: 'boolean' },
      { name: 'is_promotional', label: 'Free promotional draw', type: 'boolean' },
      { name: 'jackpot_amount', label: 'Current jackpot', type: 'money', default: 0, help: 'Set by you; grows only from real ticket sales.' },
      { name: 'jackpot_seed_amount', label: 'Jackpot reset amount', type: 'money', default: 0 },
      { name: 'jackpot_growth_pct', label: 'Jackpot growth (% of each ticket)', type: 'number', default: 0 },
      { name: 'rules', label: 'Rules', type: 'markdown', full: true },
      { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 },
      seo,
    ],
  },
  {
    key: 'categories', table: 'lottery_categories', label: 'Categories', singular: 'category', group: 'Play', roles: ['lottery_manager', 'content_manager'],
    list: [{ name: 'name', label: 'Name' }, { name: 'slug', label: 'Slug' }, { name: 'is_active', label: 'Active', type: 'boolean' }, { name: 'sort_order', label: 'Order' }],
    search: ['name'], order: ['sort_order', true], canCreate: true, canDelete: true,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'slug', label: 'Slug', type: 'slug', required: true },
      { name: 'description', label: 'Description', type: 'textarea', full: true }, { name: 'icon', label: 'Icon name', type: 'text' },
      { name: 'parent_id', label: 'Parent category', type: 'relation', relation: { table: 'lottery_categories', label: 'name' } },
      { name: 'image_url', label: 'Image', type: 'image', full: true }, { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 },
      { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'prizes', table: 'prizes', label: 'Prizes', singular: 'prize', group: 'Play', roles: ['lottery_manager'],
    description: 'Unlimited cars, houses, phones, electronics, cash and custom products.',
    list: [{ name: 'image_url', label: '', type: 'image' }, { name: 'name', label: 'Name' }, { name: 'kind', label: 'Type' }, { name: 'value', label: 'Value', type: 'money' }, { name: 'is_active', label: 'Active', type: 'boolean' }],
    search: ['name', 'brand'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'kind', label: 'Type', type: 'select', options: [['cash', 'Cash'], ['car', 'Car'], ['house', 'House'], ['phone', 'Phone'], ['electronics', 'Electronics'], ['product', 'Product'], ['other', 'Other']], default: 'product' },
      { name: 'brand', label: 'Brand', type: 'text' },
      { name: 'category_id', label: 'Category', type: 'relation', relation: { table: 'lottery_categories', label: 'name' } },
      { name: 'value', label: 'Value', type: 'money', default: 0 }, { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, default: 'ETB' },
      { name: 'description', label: 'Description', type: 'textarea', full: true },
      { name: 'image_url', label: 'Main image', type: 'image', full: true },
      { name: 'gallery', label: 'Gallery image URLs (comma separated)', type: 'tags', full: true },
      { name: 'specs', label: 'Specifications (JSON)', type: 'json', full: true, default: '{}' },
      { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'competitions', table: 'competitions', label: 'Bid Challenges', singular: 'challenge', group: 'Play', roles: ['lottery_manager'],
    description: 'Opening a challenge requires published rules and generates its seed commitment. Paid challenges stay blocked until licensing is confirmed.',
    list: [{ name: 'product_image_url', label: '', type: 'image' }, { name: 'title', label: 'Title' }, { name: 'type', label: 'Type' }, { name: 'status', label: 'Status', type: 'status' }, { name: 'closes_at', label: 'Deadline', type: 'datetime' }],
    search: ['title', 'product_name'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'slug', label: 'Slug', type: 'slug', required: true },
      { name: 'type', label: 'Game type', type: 'select', options: [['lowest_unique', 'Lowest unique bid'], ['fixed_price', 'Fixed-price prize competition'], ['custom', 'Custom challenge']], default: 'lowest_unique' },
      { name: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['open', 'Open'], ['closed', 'Closed'], ['cancelled', 'Cancelled']], default: 'draft' },
      { name: 'product_name', label: 'Product name', type: 'text', required: true },
      { name: 'prize_id', label: 'Linked prize', type: 'relation', relation: { table: 'prizes', label: 'name' } },
      { name: 'product_value', label: 'Original product value', type: 'money', default: 0 },
      { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, default: 'ETB' },
      { name: 'product_image_url', label: 'Product image', type: 'image', full: true },
      { name: 'description', label: 'Short description', type: 'textarea', full: true },
      { name: 'participation_fee', label: 'Participation fee (0 = free)', type: 'money', default: 0 },
      { name: 'bids_per_entry', label: 'Bids per paid entry', type: 'number', default: 1 },
      { name: 'min_bid', label: 'Minimum bid', type: 'money', default: 0.01 },
      { name: 'max_bid', label: 'Maximum bid', type: 'money', default: 100 },
      { name: 'bid_increment', label: 'Bid step', type: 'money', default: 0.01 },
      { name: 'max_bids_per_user', label: 'Max bids per player', type: 'number', default: 10 },
      { name: 'max_participants', label: 'Max participants (blank = unlimited)', type: 'number' },
      { name: 'opens_at', label: 'Opens (UTC)', type: 'datetime', required: true },
      { name: 'closes_at', label: 'Deadline (UTC)', type: 'datetime', required: true },
      { name: 'rules', label: 'Published rules', type: 'markdown', full: true, required: true },
      { name: 'winner_selection', label: 'Winner selection method (custom)', type: 'textarea', full: true },
      { name: 'is_featured', label: 'Featured', type: 'boolean' },
      { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 },
    ],
  },
  {
    key: 'cashback-campaigns', table: 'cashback_campaigns', label: 'Cashback campaigns', singular: 'campaign', group: 'Money', roles: ['finance_manager'], exportKey: 'cashback',
    list: [{ name: 'name', label: 'Name' }, { name: 'percentage', label: '%' }, { name: 'kind', label: 'Kind' }, { name: 'is_active', label: 'Active', type: 'boolean' }, { name: 'ends_at', label: 'Ends', type: 'datetime' }],
    search: ['name'], order: ['created_at', false], canCreate: true, canDelete: false,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'slug', label: 'Slug', type: 'slug' },
      { name: 'kind', label: 'Kind', type: 'select', options: [['standard', 'Standard'], ['promotional', 'Promotional'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['new_user', 'New users'], ['loyalty', 'Loyalty']], default: 'standard' },
      { name: 'percentage', label: 'Cashback %', type: 'number', required: true, default: 2 },
      { name: 'applies_to', label: 'Applies to (tickets, competitions)', type: 'tags', default: 'tickets' },
      { name: 'category_ids', label: 'Only these categories (none = all)', type: 'relation-multi', relation: { table: 'lottery_categories', label: 'name' }, full: true },
      { name: 'min_spend', label: 'Minimum spend', type: 'money', default: 0 },
      { name: 'max_cashback_per_tx', label: 'Max cashback per purchase', type: 'money' },
      { name: 'max_cashback_per_user', label: 'Max cashback per player', type: 'money' },
      { name: 'new_users_only', label: 'First purchase only', type: 'boolean' },
      { name: 'min_tier', label: 'Minimum loyalty level', type: 'relation', relation: { table: 'reward_tiers', label: 'name' } },
      { name: 'starts_at', label: 'Starts (UTC)', type: 'datetime' }, { name: 'ends_at', label: 'Ends (UTC)', type: 'datetime' },
      { name: 'description', label: 'Description', type: 'textarea', full: true }, { name: 'terms', label: 'Terms', type: 'markdown', full: true },
      { name: 'is_active', label: 'Active', type: 'boolean' },
    ],
  },
  {
    key: 'reward-tiers', table: 'reward_tiers', pk: 'key', label: 'Loyalty levels', singular: 'level', group: 'Engagement', roles: ['finance_manager'],
    list: [{ name: 'name', label: 'Level' }, { name: 'min_points', label: 'From points' }, { name: 'multiplier', label: 'Multiplier' }],
    order: ['min_points', true], canCreate: true, canDelete: true,
    fields: [
      { name: 'key', label: 'Key', type: 'slug', required: true, createOnly: true }, { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'min_points', label: 'Minimum lifetime points', type: 'number', required: true }, { name: 'multiplier', label: 'Points multiplier', type: 'number', default: 1 },
      { name: 'color', label: 'Colour (hex)', type: 'text' }, { name: 'benefits', label: 'Benefits (comma separated)', type: 'tags', full: true },
      { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 },
    ],
  },
  {
    key: 'reward-campaigns', table: 'reward_campaigns', label: 'Reward campaigns', singular: 'reward campaign', group: 'Engagement', roles: ['finance_manager'],
    description: 'Purchase points, referral rewards, welcome, birthday, seasonal and promotional bonuses.',
    list: [{ name: 'name', label: 'Name' }, { name: 'type', label: 'Type' }, { name: 'points', label: 'Points' }, { name: 'is_active', label: 'Active', type: 'boolean' }],
    search: ['name'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: [['purchase', 'Purchase points'], ['referral', 'Referral'], ['signup', 'Welcome'], ['birthday', 'Birthday'], ['seasonal', 'Seasonal'], ['promo', 'Promotional']], default: 'promo' },
      { name: 'points', label: 'Fixed points', type: 'number', default: 0 }, { name: 'points_per_unit', label: 'Points per 1.00 spent (purchase)', type: 'number', default: 0 },
      { name: 'description', label: 'Description', type: 'textarea', full: true }, { name: 'eligibility', label: 'Eligibility (JSON)', type: 'json', full: true, default: '{}' },
      { name: 'starts_at', label: 'Starts (UTC)', type: 'datetime' }, { name: 'ends_at', label: 'Ends (UTC)', type: 'datetime' },
      { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'wheel', table: 'wheel_segments', label: 'Promotional wheel', singular: 'segment', group: 'Engagement', roles: ['finance_manager'],
    description: 'Odds are each segment weight divided by the total. They are published to players.',
    list: [{ name: 'label', label: 'Label' }, { name: 'reward_points', label: 'Points' }, { name: 'weight', label: 'Weight' }, { name: 'is_active', label: 'Active', type: 'boolean' }],
    order: ['sort_order', true], canCreate: true, canDelete: true,
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true }, { name: 'reward_points', label: 'Points awarded', type: 'number', default: 0 },
      { name: 'weight', label: 'Weight', type: 'number', required: true, default: 10 }, { name: 'color', label: 'Colour (hex)', type: 'text' },
      { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 }, { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'payment-providers', table: 'payment_providers', label: 'Payment providers', singular: 'provider', group: 'Money', roles: ['finance_manager'],
    description: 'Only enable a real provider after it confirms in writing that it supports your licensed business ("gaming approved"). Secrets live in environment variables, never here.',
    list: [{ name: 'name', label: 'Name' }, { name: 'key', label: 'Key' }, { name: 'kind', label: 'Kind' }, { name: 'is_enabled', label: 'Enabled', type: 'boolean' }, { name: 'gaming_approved', label: 'Approved', type: 'boolean' }],
    order: ['sort_order', true], canCreate: true,
    fields: [
      { name: 'key', label: 'Key (matches code adapter)', type: 'slug', required: true, createOnly: true }, { name: 'name', label: 'Display name', type: 'text', required: true },
      { name: 'kind', label: 'Kind', type: 'select', options: [['demo', 'Demo'], ['international', 'International gateway'], ['local', 'Local gateway'], ['bank', 'Bank payments'], ['mobile_money', 'Mobile money']] },
      { name: 'countries', label: 'Countries (ISO codes, comma separated)', type: 'tags' },
      { name: 'config', label: 'Public config (JSON, no secrets)', type: 'json', full: true, default: '{}' },
      { name: 'is_enabled', label: 'Enabled', type: 'boolean' }, { name: 'gaming_approved', label: 'Provider approved this business in writing', type: 'boolean' },
      { name: 'sort_order', label: 'Sort order', type: 'number', default: 0 },
    ],
  },
  {
    key: 'homepage', table: 'homepage_sections', label: 'Homepage sections', singular: 'section', group: 'Content', roles: ['content_manager'],
    description: 'Reorder, hide or rewrite every homepage section. Known keys: hero, featured_lotteries, mega_jackpot, win_car, win_house, win_smartphone, bid_challenge, cashback, recent_winners, how_it_works, faq, newsletter.',
    list: [{ name: 'key', label: 'Key' }, { name: 'title', label: 'Title' }, { name: 'is_visible', label: 'Visible', type: 'boolean' }, { name: 'sort_order', label: 'Order' }],
    order: ['sort_order', true], canCreate: true, canDelete: false,
    fields: [
      { name: 'key', label: 'Section key', type: 'slug', required: true, createOnly: true }, { name: 'title', label: 'Title', type: 'text', full: true },
      { name: 'subtitle', label: 'Subtitle', type: 'textarea', full: true }, { name: 'body', label: 'Body', type: 'markdown', full: true },
      { name: 'image_url', label: 'Image', type: 'image', full: true },
      { name: 'cta_label', label: 'Button text', type: 'text' }, { name: 'cta_href', label: 'Button link', type: 'text' },
      { name: 'config', label: 'Extra settings (JSON)', type: 'json', full: true, default: '{}' },
      { name: 'sort_order', label: 'Order', type: 'number', default: 0 }, { name: 'is_visible', label: 'Visible', type: 'boolean', default: true },
    ],
  },
  {
    key: 'banners', table: 'banners', label: 'Banners', singular: 'banner', group: 'Content', roles: ['content_manager'],
    list: [{ name: 'image_url', label: '', type: 'image' }, { name: 'title', label: 'Title' }, { name: 'placement', label: 'Placement' }, { name: 'is_active', label: 'Active', type: 'boolean' }],
    search: ['title'], order: ['sort_order', true], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'subtitle', label: 'Subtitle', type: 'text' },
      { name: 'image_url', label: 'Image', type: 'image', full: true }, { name: 'href', label: 'Link', type: 'text' }, { name: 'cta_label', label: 'Button text', type: 'text' },
      { name: 'placement', label: 'Placement', type: 'select', options: [['hero', 'Hero'], ['home', 'Homepage'], ['promo', 'Promotional'], ['jackpot', 'Jackpot'], ['dashboard', 'Dashboard']], default: 'home' },
      { name: 'starts_at', label: 'Starts (UTC)', type: 'datetime' }, { name: 'ends_at', label: 'Ends (UTC)', type: 'datetime' },
      { name: 'sort_order', label: 'Order', type: 'number', default: 0 }, { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'announcements', table: 'announcements', label: 'Announcements', singular: 'announcement', group: 'Content', roles: ['content_manager'],
    list: [{ name: 'title', label: 'Title' }, { name: 'level', label: 'Level' }, { name: 'is_active', label: 'Active', type: 'boolean' }, { name: 'ends_at', label: 'Ends', type: 'datetime' }],
    order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true }, { name: 'body', label: 'Text', type: 'textarea', full: true }, { name: 'href', label: 'Link', type: 'text' },
      { name: 'level', label: 'Style', type: 'select', options: [['info', 'Information'], ['promo', 'Promotion'], ['warning', 'Important']], default: 'info' },
      { name: 'starts_at', label: 'Starts (UTC)', type: 'datetime' }, { name: 'ends_at', label: 'Ends (UTC)', type: 'datetime' }, { name: 'is_active', label: 'Active', type: 'boolean', default: true },
    ],
  },
  {
    key: 'notifications', table: 'broadcasts', label: 'Push notifications', singular: 'notification', group: 'Engagement', roles: ['content_manager', 'lottery_manager'],
    description: 'Saving a new notification sends it immediately to everyone who allowed notifications. New draws, published results and challenges are sent automatically.',
    list: [{ name: 'title', label: 'Title' }, { name: 'kind', label: 'Type', type: 'status' }, { name: 'sent_count', label: 'Delivered' }, { name: 'sent_at', label: 'Sent', type: 'datetime' }],
    search: ['title'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title (max 80 characters)', type: 'text', required: true, full: true, placeholder: 'Weekend jackpot event starts now' },
      { name: 'body', label: 'Message (max 200 characters)', type: 'textarea', full: true },
      { name: 'url', label: 'Opens page', type: 'text', default: '/', help: 'A page on this site, starting with / (for example /lotteries).' },
      { name: 'kind', label: 'Type', type: 'select', options: [['event', 'Event'], ['new_draw', 'New draw'], ['results', 'Results'], ['challenge', 'Challenge']], default: 'event', createOnly: true },
    ],
  },
  {
    key: 'faqs', table: 'faqs', label: 'FAQ', singular: 'question', group: 'Content', roles: ['content_manager'],
    list: [{ name: 'question', label: 'Question' }, { name: 'category', label: 'Category' }, { name: 'is_published', label: 'Published', type: 'boolean' }],
    search: ['question'], order: ['sort_order', true], canCreate: true, canDelete: true,
    fields: [
      { name: 'question', label: 'Question', type: 'text', required: true, full: true }, { name: 'answer', label: 'Answer', type: 'textarea', required: true, full: true },
      { name: 'category', label: 'Category', type: 'text', default: 'general' }, { name: 'sort_order', label: 'Order', type: 'number', default: 0 },
      { name: 'is_published', label: 'Published', type: 'boolean', default: true }, { name: 'show_on_home', label: 'Show on homepage', type: 'boolean', default: true },
    ],
  },
  {
    key: 'blog', table: 'blog_posts', label: 'Blog', singular: 'post', group: 'Content', roles: ['content_manager'],
    list: [{ name: 'title', label: 'Title' }, { name: 'is_published', label: 'Published', type: 'boolean' }, { name: 'published_at', label: 'Date', type: 'datetime' }],
    search: ['title'], order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, full: true }, { name: 'slug', label: 'Slug', type: 'slug', required: true },
      { name: 'author_name', label: 'Author', type: 'text' }, { name: 'excerpt', label: 'Excerpt', type: 'textarea', full: true },
      { name: 'body', label: 'Article (Markdown)', type: 'markdown', full: true }, { name: 'cover_url', label: 'Cover image', type: 'image', full: true },
      { name: 'tags', label: 'Tags', type: 'tags' }, { name: 'published_at', label: 'Publish date (UTC)', type: 'datetime' },
      { name: 'is_published', label: 'Published', type: 'boolean' }, seo,
    ],
  },
  {
    key: 'pages', table: 'pages', label: 'Pages', singular: 'page', group: 'Content', roles: ['content_manager'],
    description: 'About, Contact, Terms, Privacy, Responsible Play, How It Works, and any new page (served at /your-slug).',
    list: [{ name: 'title', label: 'Title' }, { name: 'slug', label: 'URL' }, { name: 'updated_at', label: 'Updated', type: 'datetime' }],
    order: ['slug', true], canCreate: true, canDelete: true,
    fields: [{ name: 'title', label: 'Title', type: 'text', required: true }, { name: 'slug', label: 'Slug', type: 'slug', required: true }, { name: 'body', label: 'Content (Markdown)', type: 'markdown', full: true }, seo],
  },
  {
    key: 'testimonials', table: 'testimonials', label: 'Testimonials', singular: 'testimonial', group: 'Content', roles: ['content_manager'],
    description: 'Players submit reviews from their dashboard; they arrive here unpublished. Check each one is genuine, tick “verified”, then publish. Never publish invented quotes.',
    list: [{ name: 'name', label: 'Name' }, { name: 'rating', label: 'Stars' }, { name: 'city', label: 'City' }, { name: 'is_verified', label: 'Verified', type: 'boolean' }, { name: 'is_published', label: 'Published', type: 'boolean' }, { name: 'created_at', label: 'Received', type: 'datetime' }],
    order: ['created_at', false], canCreate: true, canDelete: true,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true }, { name: 'winner_id', label: 'Verified winner', type: 'relation', relation: { table: 'winners', label: 'public_name', filter: ['status', 'verified'] } },
      { name: 'quote', label: 'Quote (their own words)', type: 'textarea', required: true, full: true },
      { name: 'rating', label: 'Stars (1–5)', type: 'number' }, { name: 'city', label: 'City', type: 'text' }, { name: 'avatar_url', label: 'Photo (with consent)', type: 'image', full: true },
      { name: 'is_verified', label: 'I confirm this is a real, consented quote', type: 'boolean' }, { name: 'is_published', label: 'Published', type: 'boolean' },
      { name: 'sort_order', label: 'Order', type: 'number', default: 0 },
    ],
  },
  {
    key: 'newsletter', table: 'newsletter_subscribers', label: 'Newsletter', singular: 'subscriber', group: 'Content', roles: ['content_manager'], readOnly: true, exportKey: 'newsletter',
    list: [{ name: 'email', label: 'Email' }, { name: 'status', label: 'Status', type: 'status' }, { name: 'created_at', label: 'Joined', type: 'datetime' }],
    search: ['email'], order: ['created_at', false], fields: [],
  },
  {
    key: 'messages', table: 'contact_messages', label: 'Contact messages', singular: 'message', group: 'Content', roles: ['support_manager'],
    list: [{ name: 'name', label: 'From' }, { name: 'email', label: 'Email' }, { name: 'subject', label: 'Subject' }, { name: 'status', label: 'Status', type: 'status' }, { name: 'created_at', label: 'Received', type: 'datetime' }],
    search: ['email', 'subject'], order: ['created_at', false],
    fields: [
      { name: 'name', label: 'From', type: 'text', createOnly: true }, { name: 'email', label: 'Email', type: 'text', createOnly: true },
      { name: 'subject', label: 'Subject', type: 'text', createOnly: true, full: true }, { name: 'message', label: 'Message', type: 'textarea', createOnly: true, full: true },
      { name: 'status', label: 'Status', type: 'select', options: [['new', 'New'], ['read', 'Read'], ['archived', 'Archived']] },
    ],
  },
];

export const getResource = (key: string) => RESOURCES.find((r) => r.key === key) ?? null;
