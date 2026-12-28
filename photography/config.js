/* ==========================================================================
   Photography collection · Supabase configuration
   --------------------------------------------------------------------------
   URL 和 publishable key 会出现在浏览器里，是 Supabase 设计上的公开信息；
   真正的权限由数据库的 Row Level Security 控制。
   如果更换了项目或站长邮箱，这里和 photography/setup.sql 需要一起更新。
   ========================================================================== */

window.PHOTO_CONFIG = {
  supabaseUrl: 'https://mxkhcswrdkqmqhrcwjxl.supabase.co',
  supabaseKey: 'sb_publishable_tJ2rvFCzP4Z6cpZszhlpww_MsBoDTOL',
  ownerEmail: 'yangxinyu20070912@qq.com',
  ownerName: '杨新宇',
  publicBucket: 'photography-public',
  pendingBucket: 'photography-pending',
  albumBucket: 'photography-albums',
  maxFileBytes: 15 * 1024 * 1024,
  pageSize: 6
};
