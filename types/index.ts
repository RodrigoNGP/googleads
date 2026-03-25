export interface Session {
  auth: string
  session: string
  user: string
  role: 'ngp' | 'cliente'
  username: string
  expires: string
  metaToken?: string
  metaAccount?: string
}

export interface Cliente {
  username: string
  nome: string
  meta_account_id?: string
}

export interface Campaign {
  id: string
  name: string
  status: string
  objective: string
  spend: number
  impressions: number
  clicks: number
  ctr: number
  cpc: number
  conversations: number
  leads: number
  purchases: number
  purchaseValue: number
  roas: number
  reach: number
}

export interface Adset {
  id: string
  name: string
  status: string
  spend: number
  impressions: number
  clicks: number
  ctr: number
  cpc: number
  conversations: number
  leads: number
  purchases: number
}

export interface Ad {
  id: string
  name: string
  status: string
  spend: number
  impressions: number
  clicks: number
  ctr: number
  creative?: { thumbnail_url?: string }
}

export interface DateParam {
  date_preset?: string
  time_range?: string
}
