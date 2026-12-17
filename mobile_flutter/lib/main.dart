import 'package:flutter/material.dart';

void main() {
  runApp(const AikiConnectApp());
}

class AikiConnectColors {
  static const navy = Color(0xFF102B50);
  static const orange = Color(0xFFF28C28);
  static const white = Color(0xFFFFFFFF);
  static const lightBg = Color(0xFFF1F4F8);
}

class AikiConnectApp extends StatelessWidget {
  const AikiConnectApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'AikiConnect',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: AikiConnectColors.navy,
          primary: AikiConnectColors.navy,
          secondary: AikiConnectColors.orange,
          surface: AikiConnectColors.white,
        ),
        scaffoldBackgroundColor: AikiConnectColors.white,
        useMaterial3: true,
      ),
      home: const AikiConnectShell(),
    );
  }
}

/// Canonical 32 mobile screens mapped into the 5-tab bottom navigation shell + route flows.
enum MobileScreenRoute {
  splash,
  onboarding,
  languageSelection,
  registration,
  login,
  phoneOtpVerification,
  forgotPassword,
  roleSelection,
  customerProfile,
  providerProfileSetup,
  home,
  serviceCategories,
  searchProfessionals,
  searchFilters,
  professionalProfile,
  portfolioGallery,
  requestService,
  jobDetails,
  quotationDetails,
  bookingConfirmation,
  chat,
  notifications,
  customerDashboard,
  providerDashboard,
  myBookings,
  earningsDashboard,
  subscriptionPlans,
  paymentHistory,
  reviewsAndRatings,
  savedProfessionals,
  helpAndSupport,
  settings,
}

class AikiConnectShell extends StatefulWidget {
  const AikiConnectShell({super.key});

  @override
  State<AikiConnectShell> createState() => _AikiConnectShellState();
}

class _AikiConnectShellState extends State<AikiConnectShell> {
  int _selectedIndex = 0;
  String _language = 'en';

  static const _navLabelsEn = ['Home', 'Search', 'Jobs', 'Messages', 'Profile'];
  static const _navLabelsHa = ['Gida', 'Bincike', 'Ayyuka', 'Sakonni', 'Asusu'];

  @override
  Widget build(BuildContext context) {
    final labels = _language == 'ha' ? _navLabelsHa : _navLabelsEn;

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AikiConnectColors.navy,
        foregroundColor: AikiConnectColors.white,
        title: const Text('AikiConnect'),
        actions: [
          TextButton(
            onPressed: () {
              setState(() {
                _language = _language == 'en' ? 'ha' : 'en';
              });
            },
            child: Text(
              _language == 'en' ? 'HA' : 'EN',
              style: const TextStyle(color: AikiConnectColors.orange, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
      body: IndexedStack(
        index: _selectedIndex,
        children: [
          _buildHomeTab(),
          _buildSearchTab(),
          _buildJobsTab(),
          _buildMessagesTab(),
          _buildProfileTab(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        backgroundColor: AikiConnectColors.white,
        indicatorColor: AikiConnectColors.lightBg,
        onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), label: labels[0]),
          NavigationDestination(icon: const Icon(Icons.search), label: labels[1]),
          NavigationDestination(icon: const Icon(Icons.work_outline), label: labels[2]),
          NavigationDestination(icon: const Icon(Icons.chat_bubble_outline), label: labels[3]),
          NavigationDestination(icon: const Icon(Icons.person_outline), label: labels[4]),
        ],
      ),
    );
  }

  Widget _buildHomeTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          _language == 'ha'
              ? 'Nemo Kwararru a Jihar Kano'
              : 'Find Verified Professionals in Kano',
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: AikiConnectColors.navy),
        ),
        const SizedBox(height: 8),
        const Text('Connect with engineers, solar technicians, tailors, and digital specialists.'),
      ],
    );
  }

  Widget _buildSearchTab() => const Center(child: Text('Search Professionals & Kano LGA Filters'));
  Widget _buildJobsTab() => const Center(child: Text('Job Requests, Quotations & Bookings'));
  Widget _buildMessagesTab() => const Center(child: Text('Real-Time Chat & Booking References'));
  Widget _buildProfileTab() => const Center(child: Text('Customer / Provider Profile, Earnings & Settings'));
}
