// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { context } from './efcore-test-helpers';

/** Små EF Core-modeller (C#) der dækker konstruktionerne; bruges af frem og tilbage-testene og compile-testen. */
export const MODELS: Record<string, string> = {
  'TPH, TPT og TPC': `#nullable enable
    public abstract class Animal { public int Id {get;set;} public string Name {get;set;} = ""; }
    public class Dog : Animal { public string Breed {get;set;} = ""; }
    public class Cat : Animal { public int Lives {get;set;} }
    ${context({ Animal: 'Animals', Dog: 'Dogs', Cat: 'Cats' }, `modelBuilder.Entity<Animal>().UseTptMappingStrategy();`)}`,
  'owned, komplekse typer og OwnsMany': `#nullable enable
    public class Address { public string Street {get;set;} = ""; public string? City {get;set;} }
    public class Line { public string Text {get;set;} = ""; public int Qty {get;set;} }
    public class Dims { public int W {get;set;} public int H {get;set;} }
    public class Customer { public int Id {get;set;} public Address Home {get;set;} = new(); public Dims Size {get;set;} = new(); public List<Line> Lines {get;set;} = new(); }
    ${context({ Customer: 'Customers' }, `modelBuilder.Entity<Customer>().OwnsOne(c => c.Home); modelBuilder.Entity<Customer>().ComplexProperty(c => c.Size); modelBuilder.Entity<Customer>().OwnsMany(c => c.Lines);`)}`,
  'flere relationer, OnDelete, selv-relation og sammensat nøgle': `#nullable enable
    public class Venue { public int Id {get;set;} public string Name {get;set;} = "";
      [InverseProperty(nameof(Gig.HomeVenue))] public List<Gig> HomeGigs {get;set;} = new();
      [InverseProperty(nameof(Gig.AwayVenue))] public List<Gig> AwayGigs {get;set;} = new(); }
    public class Gig { public int Id {get;set;} public int HomeVenueId {get;set;} public Venue HomeVenue {get;set;} = null!;
      public int? AwayVenueId {get;set;} public Venue? AwayVenue {get;set;} }
    public class Category { public int Id {get;set;} public int? ParentId {get;set;} public Category? Parent {get;set;} public List<Category> Children {get;set;} = new(); }
    public class Parent { public int A {get;set;} public int B {get;set;} public List<Child> Children {get;set;} = new(); }
    public class Child { public int Id {get;set;} public int PA {get;set;} public int PB {get;set;} public Parent Parent {get;set;} = null!; }
    ${context(
      {
        Venue: 'Venues',
        Gig: 'Gigs',
        Category: 'Categories',
        Parent: 'Parents',
        Child: 'Children',
      },
      `modelBuilder.Entity<Gig>().HasOne(g => g.HomeVenue).WithMany(v => v.HomeGigs).HasForeignKey(g => g.HomeVenueId).OnDelete(DeleteBehavior.Restrict);
       modelBuilder.Entity<Parent>().HasKey(p => new { p.A, p.B });
       modelBuilder.Entity<Child>().HasOne(c => c.Parent).WithMany(p => p.Children).HasForeignKey(c => new { c.PA, c.PB }).OnDelete(DeleteBehavior.Cascade);`,
    )}`,
  'mange-til-mange med egen koblingstabel og kolonner': `#nullable enable
    public class Post { public int Id {get;set;} public List<Tag> Tags {get;set;} = new(); }
    public class Tag { public int Id {get;set;} public List<Post> Posts {get;set;} = new(); }
    public class PostTag { public int PostId {get;set;} public int TagId {get;set;} public DateTime AddedOn {get;set;} public Post Post {get;set;} = null!; public Tag Tag {get;set;} = null!; }
    ${context({ Post: 'Posts', Tag: 'Tags' }, `modelBuilder.Entity<Post>().HasMany(p => p.Tags).WithMany(t => t.Posts).UsingEntity<PostTag>(j => { j.ToTable("TaggedPosts"); j.HasKey(x => new { x.PostId, x.TagId }); });`)}`,
  'konverteringer, skyggeegenskaber og backing fields': `#nullable enable
    public enum Status { Open, Closed }
    public readonly record struct TicketId(Guid Value);
    public class Line { public int Id {get;set;} }
    public class Ticket { public TicketId Id {get;set;} public Status Status {get;set;} public decimal Price {get;set;}
      private readonly List<Line> _lines = new(); public IReadOnlyCollection<Line> Lines => _lines.AsReadOnly(); }
    ${context(
      { Ticket: 'Tickets', Line: 'Lines' },
      `modelBuilder.Entity<Ticket>().Property(t => t.Id).HasConversion(i => i.Value, v => new TicketId(v));
       modelBuilder.Entity<Ticket>().Property(t => t.Status).HasConversion<string>().HasMaxLength(20);
       modelBuilder.Entity<Ticket>().Property(t => t.Price).HasPrecision(10, 2);
       modelBuilder.Entity<Ticket>().Property<DateTime>("Created");
       modelBuilder.Entity<Ticket>().HasMany(t => t.Lines).WithOne().HasForeignKey("TicketId");`,
    )}`,
  'sammensatte, unikke, filtrerede og navngivne indekser': `#nullable enable
    [Index(nameof(Number), nameof(Placed), IsUnique = true, Name = "UX_Number_Placed")]
    public class Order { public int Id {get;set;} public int Number {get;set;} public DateTime Placed {get;set;} public string? Ref {get;set;} public string Note {get;set;} = ""; }
    ${context(
      { Order: 'Orders' },
      `modelBuilder.Entity<Order>().HasIndex(o => o.Ref).IsUnique().HasFilter("[Ref] IS NOT NULL").HasDatabaseName("UX_Ref");
       modelBuilder.Entity<Order>().HasIndex(o => new { o.Note, o.Placed });
       modelBuilder.Entity<Order>().HasIndex(o => o.Note).HasFilter("[Note] <> \\"\\"");`,
    )}`,
};
