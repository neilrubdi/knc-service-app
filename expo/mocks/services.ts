import { Service } from '@/types';

export const services: Service[] = [
  {
    id: '1',
    title: 'General Maintenance',
    description: 'Plastering, roofing, flooring, painting and general repairs',
    icon: 'Wrench',
    category: 'maintenance',
  },
  {
    id: '2',
    title: 'Electrical',
    description: 'Wiring, rewiring, fuse boards, lighting and electrical installations',
    icon: 'Zap',
    category: 'electrical',
  },
  {
    id: '3',
    title: 'Plumbing',
    description: 'Pipe fitting, boiler repairs, bathroom installations and drainage',
    icon: 'Droplets',
    category: 'plumbing',
  },
  {
    id: '4',
    title: 'Construction & Refurb',
    description: 'Extensions, conversions and property transformations',
    icon: 'HardHat',
    category: 'construction',
  },
  {
    id: '5',
    title: 'Commercial Maintenance',
    description: 'Planned and reactive services for businesses',
    icon: 'Building2',
    category: 'commercial',
  },
  {
    id: '6',
    title: 'Shop & Retail Fit-Outs',
    description: 'Shopfront works to bespoke interiors',
    icon: 'Store',
    category: 'retail',
  },
  {
    id: '7',
    title: 'IT & Office Setup',
    description: 'Cabling, networking and workstation configuration',
    icon: 'Monitor',
    category: 'it',
  },
  {
    id: '8',
    title: 'Emergency Response',
    description: 'Round-the-clock urgent repair assistance',
    icon: 'Siren',
    category: 'emergency',
  },
];

export const serviceDetails: Record<string, { overview: string; includes: string[]; benefits: string[] }> = {
  'General Maintenance': {
    overview: 'Our general maintenance service covers all aspects of property upkeep. From minor repairs to full refurbishments, our skilled tradespersons deliver high-quality workmanship.',
    includes: ['Plastering & rendering', 'Roofing repairs & maintenance', 'Flooring installation', 'Painting & decorating', 'Carpentry & joinery', 'Tiling & grouting', 'Door & window repairs'],
    benefits: ['Fully insured tradespeople', 'Free no-obligation quotes', 'Quality guaranteed workmanship', 'Same-day emergency response'],
  },
  'Electrical': {
    overview: 'Our certified electricians handle everything from simple socket installations to full property rewires. All work is carried out to BS 7671 standards and certified.',
    includes: ['Full & partial rewiring', 'Consumer unit upgrades', 'Lighting design & installation', 'Socket & switch installation', 'Electrical safety inspections (EICR)', 'Smart home installations', 'EV charger installation'],
    benefits: ['NICEIC/NAPIT registered', 'Part P compliant', 'Certificates provided', '18th Edition qualified'],
  },
  'Plumbing': {
    overview: 'From leaking taps to complete bathroom installations, our qualified plumbers provide reliable and efficient plumbing services for residential and commercial properties.',
    includes: ['Boiler installation & servicing', 'Central heating systems', 'Bathroom installation', 'Kitchen plumbing', 'Pipe repairs & replacement', 'Drainage & unblocking', 'Water tank installation'],
    benefits: ['Gas Safe registered engineers', 'Manufacturer warranties', 'Emergency callout available', 'Competitive fixed pricing'],
  },
  'Construction & Refurb': {
    overview: 'We deliver complete construction and refurbishment projects, from planning to handover. Our experienced team manages every aspect of your build.',
    includes: ['House extensions', 'Loft conversions', 'Garage conversions', 'Kitchen & bathroom refurbs', 'Structural alterations', 'New builds', 'Renovation projects'],
    benefits: ['Project management included', 'Building regulations compliant', 'Architect partnerships', 'Phased payment plans'],
  },
  'Commercial Maintenance': {
    overview: 'We provide comprehensive maintenance solutions for commercial properties, including offices, warehouses, and retail spaces. Planned and reactive maintenance available.',
    includes: ['Planned preventive maintenance', 'Reactive repair services', 'HVAC maintenance', 'Fire safety systems', 'Access control maintenance', 'Building fabric repairs', 'Health & safety compliance'],
    benefits: ['24/7 emergency response', 'Service level agreements', 'Dedicated account manager', 'Compliance documentation'],
  },
  'Shop & Retail Fit-Outs': {
    overview: 'Transform your retail space with our bespoke fit-out services. We create engaging retail environments that drive footfall and sales.',
    includes: ['Shopfront installation', 'Interior fit-outs', 'Display & shelving systems', 'Lighting design', 'Flooring solutions', 'Signage installation', 'Security installations'],
    benefits: ['Minimal disruption to trading', 'Design consultation', 'Fixed price contracts', 'After-care support'],
  },
  'IT & Office Setup': {
    overview: 'Professional IT infrastructure and office setup services. We handle the technical side so you can focus on your business.',
    includes: ['Cat5e/Cat6 cabling', 'Server room setup', 'Workstation configuration', 'Network infrastructure', 'Wi-Fi solutions', 'AV installations', 'Cable management'],
    benefits: ['Certified engineers', 'Testing & certification', 'Future-proof solutions', 'Ongoing support plans'],
  },
  'Emergency Response': {
    overview: 'Our 24/7 emergency response team is always ready. Whether it is a burst pipe, electrical fault, or security issue, we are here when you need us most.',
    includes: ['Burst pipe repair', 'Emergency electrical work', 'Lock changes', 'Boarding up', 'Emergency glazing', 'Flood response', 'Storm damage repair'],
    benefits: ['Available 24/7, 365 days', 'Rapid response times', 'Temporary fixes available', 'Insurance claim support'],
  },
};
