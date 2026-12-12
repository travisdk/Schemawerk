// Copyright (c) 2026 Henrik Juhl. All rights reserved.
using Microsoft.EntityFrameworkCore;

namespace Club.Infrastructure;

public class ClubContext : DbContext, IUnitOfWork
{
    public DbSet<Member> Members { get; set; }
    public DbSet<Booking> Bookings { get; set; }
    public DbSet<CleaningService> CleaningServices { get; set; }
    public DbSet<ConcertEvent> Concerts { get; set; }
    public DbSet<TournamentEvent> Tournaments { get; set; }
    public Task Save() => Task.CompletedTask;
}
